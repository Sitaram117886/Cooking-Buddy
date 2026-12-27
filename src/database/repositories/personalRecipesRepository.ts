import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import { personalRecipeIdSchema, personalRecipeRecordSchema, validateOrThrow } from '../schemas';
import type {
  IsoTimestamp,
  PersonalRecipeIngredient,
  PersonalRecipeRecord,
  PersonalRecipeStep,
} from '../types';

export interface PersonalRecipeIngredientInput {
  ingredientRowId?: string;
  name: string;
  quantity?: string | null;
}

export interface PersonalRecipeStepInput {
  stepId?: string;
  text: string;
}

export interface CreatePersonalRecipeInput {
  name: string;
  description?: string | null;
  prepTimeMins: number;
  cookTimeMins: number;
  servings: number;
  ingredients: readonly PersonalRecipeIngredientInput[];
  steps: readonly PersonalRecipeStepInput[];
}

export interface UpdatePersonalRecipeInput {
  name?: string;
  description?: string | null;
  prepTimeMins?: number;
  cookTimeMins?: number;
  servings?: number;
  ingredients?: readonly PersonalRecipeIngredientInput[];
  steps?: readonly PersonalRecipeStepInput[];
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sortPersonalRecipesDesc(a: PersonalRecipeRecord, b: PersonalRecipeRecord): number {
  return (
    b.updatedAt.localeCompare(a.updatedAt) ||
    b.createdAt.localeCompare(a.createdAt) ||
    a.recipeId.localeCompare(b.recipeId)
  );
}

function normalizeIngredients(
  inputs: readonly PersonalRecipeIngredientInput[],
): PersonalRecipeIngredient[] {
  return inputs.map((item, index) => ({
    ingredientRowId:
      item.ingredientRowId && item.ingredientRowId.trim().length > 0
        ? item.ingredientRowId.trim()
        : generateRecordId('mring'),
    position: index,
    name: item.name,
    quantity: normalizeOptionalString(item.quantity),
  }));
}

function normalizeSteps(inputs: readonly PersonalRecipeStepInput[]): PersonalRecipeStep[] {
  return inputs.map((step, index) => ({
    stepId:
      step.stepId && step.stepId.trim().length > 0 ? step.stepId.trim() : generateRecordId('mrstp'),
    order: index + 1,
    text: step.text,
  }));
}

export function createPersonalRecipesRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Lists all active personal recipes sorted by `updatedAt` descending. */
    async listActive(): Promise<PersonalRecipeRecord[]> {
      try {
        const all = await database.personalRecipes.toArray();
        return all.filter((recipe) => recipe.deletedAt === null).sort(sortPersonalRecipesDesc);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Lists all personal recipes including soft-deleted rows (used by Cooking History
     * to resolve last known recipe names when a personal recipe is in Recently Deleted).
     */
    async listAllIncludingDeleted(): Promise<PersonalRecipeRecord[]> {
      try {
        const all = await database.personalRecipes.toArray();
        return all.sort(sortPersonalRecipesDesc);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Retrieves an active personal recipe by `recipeId`, returning `undefined` if missing or soft-deleted. */
    async getById(recipeId: string): Promise<PersonalRecipeRecord | undefined> {
      const validId = validateOrThrow(personalRecipeIdSchema, recipeId, 'personalRecipes.recipeId');
      try {
        const row = await database.personalRecipes.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Creates a new personal recipe with a disjoint `myrec_*` ID inside a read-write transaction.
     * Enforces per-recipe Zod validation bounds with no artificial recipe-count cap (MR-D10).
     */
    async createRecipe(
      input: CreatePersonalRecipeInput,
      options?: { now?: IsoTimestamp },
    ): Promise<PersonalRecipeRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        personalRecipeRecordSchema,
        {
          recipeId: generateRecordId('myrec'),
          name: input.name,
          previousName: null,
          description: normalizeOptionalString(input.description),
          prepTimeMins: input.prepTimeMins,
          cookTimeMins: input.cookTimeMins,
          servings: input.servings,
          ingredients: normalizeIngredients(input.ingredients),
          steps: normalizeSteps(input.steps),
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'personalRecipes.create',
      );

      try {
        await database.transaction('rw', database.personalRecipes, async () => {
          await database.personalRecipes.add(record);
        });

        notifier.notify({
          table: 'personalRecipes',
          recordId: record.recipeId,
          operation: 'create',
          revision: record.revision,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Updates an active personal recipe with optimistic concurrency control.
     * MR-D2: Retains ONLY the immediately previous name when the trimmed name changes;
     * editing non-name fields leaves `previousName` untouched.
     */
    async updateRecipe(
      recipeId: string,
      expectedRevision: number,
      input: UpdatePersonalRecipeInput,
      options?: { now?: IsoTimestamp },
    ): Promise<PersonalRecipeRecord> {
      const validId = validateOrThrow(personalRecipeIdSchema, recipeId, 'personalRecipes.recipeId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.personalRecipes, async () => {
          const existing = await database.personalRecipes.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('personalRecipes', validId);
          }
          assertExpectedRevision('personalRecipes', validId, expectedRevision, existing.revision);

          const rawNextName = input.name !== undefined ? input.name : existing.name;
          const trimmedNextName = rawNextName.trim();
          const nextPreviousName =
            trimmedNextName.length > 0 && trimmedNextName !== existing.name
              ? existing.name
              : existing.previousName;

          const candidate = validateOrThrow(
            personalRecipeRecordSchema,
            {
              ...existing,
              name: rawNextName,
              previousName: nextPreviousName,
              description:
                input.description !== undefined
                  ? normalizeOptionalString(input.description)
                  : existing.description,
              prepTimeMins:
                input.prepTimeMins !== undefined ? input.prepTimeMins : existing.prepTimeMins,
              cookTimeMins:
                input.cookTimeMins !== undefined ? input.cookTimeMins : existing.cookTimeMins,
              servings: input.servings !== undefined ? input.servings : existing.servings,
              ingredients:
                input.ingredients !== undefined
                  ? normalizeIngredients(input.ingredients)
                  : existing.ingredients,
              steps: input.steps !== undefined ? normalizeSteps(input.steps) : existing.steps,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'personalRecipes.update',
          );

          await database.personalRecipes.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'personalRecipes',
          recordId: updated.recipeId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically soft-deletes a personal recipe into 30-day Recently Deleted (MR-D1).
     * Never modifies or deletes linked `cookingHistory`, `cookingSessions`, or `sessionNotes` (MR-D2).
     */
    async softDeleteRecipe(
      recipeId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: PersonalRecipeRecord }> {
      const validId = validateOrThrow(personalRecipeIdSchema, recipeId, 'personalRecipes.recipeId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.personalRecipes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.personalRecipes.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('personalRecipes', validId);
            }
            assertExpectedRevision('personalRecipes', validId, expectedRevision, existing.revision);

            const updatedRecipe = validateOrThrow(
              personalRecipeRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'personalRecipes.softDelete',
            );
            await database.personalRecipes.put(updatedRecipe);

            const deleted = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'personalRecipes',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deleted);

            return {
              deletedRecordId: deleted.deletedRecordId,
              record: updatedRecipe,
            };
          },
        );

        notifier.notify({
          table: 'personalRecipes',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });

        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },
  };
}

export const personalRecipesRepository = createPersonalRecipesRepository();
