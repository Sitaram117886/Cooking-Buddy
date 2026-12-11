import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { ConstraintViolationError, normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord, restoreRecentlyDeletedGroup } from '../recentlyDeleted';
import {
  customMealRecordSchema,
  mealPlanDaySchema,
  mealPlanEntryRecordSchema,
  mealSlotSchema,
  nonEmptyIdSchema,
  validateOrThrow,
} from '../schemas';
import type {
  CustomMealRecord,
  IsoTimestamp,
  MealPlanDay,
  MealPlanEntryRecord,
  MealSlot,
  RestoreOperationResult,
} from '../types';

export interface CreateCustomMealInput {
  name: string;
  description?: string | null;
}

export interface UpdateCustomMealInput {
  name?: string;
  description?: string | null;
}

export interface AddMealPlanEntryInput {
  day: MealPlanDay;
  mealSlot: MealSlot;
  recipeId?: string | null;
  customMealId?: string | null;
  servings?: number | null;
}

export interface UpdateMealPlanEntryInput {
  day?: MealPlanDay;
  mealSlot?: MealSlot;
  servings?: number | null;
  position?: number;
}

export interface ReorderSlotItem {
  entryId: string;
  expectedRevision: number;
}

export function createMealPlannerRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    async listActiveCustomMeals(): Promise<CustomMealRecord[]> {
      try {
        const rows = await database.customMeals.toArray();
        return rows
          .filter((m) => m.deletedAt === null)
          .sort((a, b) => a.name.localeCompare(b.name));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getCustomMealById(customMealId: string): Promise<CustomMealRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, customMealId, 'customMeals.customMealId');
      try {
        const row = await database.customMeals.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Different custom meal definitions may share the same name (D09). */
    async createCustomMeal(
      input: CreateCustomMealInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CustomMealRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        customMealRecordSchema,
        {
          customMealId: generateRecordId('cmeal'),
          name: input.name,
          description: input.description ?? null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'customMeals.create',
      );

      try {
        await database.customMeals.add(record);
        notifier.notify({
          table: 'customMeals',
          recordId: record.customMealId,
          operation: 'create',
          revision: record.revision,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateCustomMeal(
      customMealId: string,
      expectedRevision: number,
      input: UpdateCustomMealInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CustomMealRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, customMealId, 'customMeals.customMealId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.customMeals, async () => {
          const existing = await database.customMeals.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('customMeals', validId);
          }
          assertExpectedRevision('customMeals', validId, expectedRevision, existing.revision);

          const candidate = validateOrThrow(
            customMealRecordSchema,
            {
              ...existing,
              name: input.name !== undefined ? input.name : existing.name,
              description:
                input.description !== undefined ? input.description : existing.description,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'customMeals.update',
          );
          await database.customMeals.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'customMeals',
          recordId: updated.customMealId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically soft-deletes a custom meal and all its active scheduled planner entries
     * linked via groupId and parentDeletedRecordId (Blueprint §13.2, D15).
     */
    async softDeleteCustomMeal(
      customMealId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      deletedRecordId: string;
      dependentDeletedRecordIds: string[];
      record: CustomMealRecord;
    }> {
      const validId = validateOrThrow(nonEmptyIdSchema, customMealId, 'customMeals.customMealId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.customMeals,
          database.mealPlanEntries,
          database.recentlyDeleted,
          async () => {
            const existing = await database.customMeals.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('customMeals', validId);
            }
            assertExpectedRevision('customMeals', validId, expectedRevision, existing.revision);

            const updatedMeal = validateOrThrow(
              customMealRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'customMeals.softDelete',
            );
            await database.customMeals.put(updatedMeal);

            const groupId = generateRecordId('grp');
            const parentDeleted = buildRecentlyDeletedRecord({
              groupId,
              parentDeletedRecordId: null,
              originalTable: 'customMeals',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(parentDeleted);

            const entries = await database.mealPlanEntries
              .where('customMealId')
              .equals(validId)
              .toArray();
            const dependentDeletedRecordIds: string[] = [];
            const affectedEntries: Array<{ entryId: string; revision: number }> = [];

            for (const entry of entries) {
              if (entry.deletedAt !== null) {
                continue;
              }
              const updatedEntry = validateOrThrow(
                mealPlanEntryRecordSchema,
                {
                  ...entry,
                  updatedAt: now,
                  deletedAt: now,
                  revision: nextRevision(entry.revision),
                },
                'mealPlanEntries.cascadeSoftDelete',
              );
              await database.mealPlanEntries.put(updatedEntry);

              const depDeleted = buildRecentlyDeletedRecord({
                groupId,
                parentDeletedRecordId: parentDeleted.deletedRecordId,
                originalTable: 'mealPlanEntries',
                originalRecordId: entry.entryId,
                recordSnapshot: { ...entry },
                deletedAt: now,
              });
              await database.recentlyDeleted.add(depDeleted);
              dependentDeletedRecordIds.push(depDeleted.deletedRecordId);
              affectedEntries.push({ entryId: entry.entryId, revision: updatedEntry.revision });
            }

            return {
              deletedRecordId: parentDeleted.deletedRecordId,
              dependentDeletedRecordIds,
              record: updatedMeal,
              affectedEntries,
            };
          },
        );

        notifier.notify({
          table: 'customMeals',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        for (const entry of result.affectedEntries) {
          notifier.notify({
            table: 'mealPlanEntries',
            recordId: entry.entryId,
            operation: 'soft_delete',
            revision: entry.revision,
          });
        }
        return {
          deletedRecordId: result.deletedRecordId,
          dependentDeletedRecordIds: result.dependentDeletedRecordIds,
          record: result.record,
        };
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listEntriesForSlot(day: MealPlanDay, mealSlot: MealSlot): Promise<MealPlanEntryRecord[]> {
      const validDay = validateOrThrow(mealPlanDaySchema, day, 'mealPlanEntries.day');
      const validSlot = validateOrThrow(mealSlotSchema, mealSlot, 'mealPlanEntries.mealSlot');
      try {
        const rows = await database.mealPlanEntries
          .where('[day+mealSlot]')
          .equals([validDay, validSlot])
          .toArray();
        return rows.filter((e) => e.deletedAt === null).sort((a, b) => a.position - b.position);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listAllActiveEntries(): Promise<MealPlanEntryRecord[]> {
      try {
        const rows = await database.mealPlanEntries.toArray();
        return rows
          .filter((e) => e.deletedAt === null)
          .sort((a, b) => {
            if (a.day !== b.day) return a.day.localeCompare(b.day);
            if (a.mealSlot !== b.mealSlot) return a.mealSlot.localeCompare(b.mealSlot);
            return a.position - b.position;
          });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Enforces XOR (recipeId vs customMealId), active customMeal FK, and
     * no duplicate active recipe OR custom meal in the same day + slot (§12.1, D09).
     */
    async addEntry(
      input: AddMealPlanEntryInput,
      options?: { now?: IsoTimestamp },
    ): Promise<MealPlanEntryRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const baseCandidate = validateOrThrow(
        mealPlanEntryRecordSchema,
        {
          entryId: generateRecordId('mpe'),
          day: input.day,
          mealSlot: input.mealSlot,
          recipeId: input.recipeId ?? null,
          customMealId: input.customMealId ?? null,
          servings: input.servings ?? null,
          position: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'mealPlanEntries.create',
      );

      try {
        const created = await database.transaction(
          'rw',
          database.mealPlanEntries,
          database.customMeals,
          async () => {
            if (baseCandidate.customMealId !== null) {
              const meal = await database.customMeals.get(baseCandidate.customMealId);
              if (!meal || meal.deletedAt !== null) {
                throw new ConstraintViolationError(
                  'mealPlanEntries',
                  'active_custom_meal',
                  `Cannot schedule missing or deleted custom meal: ${baseCandidate.customMealId}`,
                );
              }
            }

            const slotRows = await database.mealPlanEntries
              .where('[day+mealSlot]')
              .equals([baseCandidate.day, baseCandidate.mealSlot])
              .toArray();
            const activeSlotRows = slotRows.filter((r) => r.deletedAt === null);

            if (
              baseCandidate.recipeId !== null &&
              activeSlotRows.some((r) => r.recipeId === baseCandidate.recipeId)
            ) {
              throw new ConstraintViolationError(
                'mealPlanEntries',
                'unique_active_recipe_in_slot',
                `Recipe ${baseCandidate.recipeId} is already planned in ${baseCandidate.day} ${baseCandidate.mealSlot}.`,
              );
            }

            if (
              baseCandidate.customMealId !== null &&
              activeSlotRows.some((r) => r.customMealId === baseCandidate.customMealId)
            ) {
              throw new ConstraintViolationError(
                'mealPlanEntries',
                'unique_active_custom_meal_in_slot',
                `Custom meal ${baseCandidate.customMealId} is already planned in ${baseCandidate.day} ${baseCandidate.mealSlot}.`,
              );
            }

            const nextPosition =
              activeSlotRows.length === 0
                ? 0
                : Math.max(...activeSlotRows.map((r) => r.position)) + 1;

            const record: MealPlanEntryRecord = {
              ...baseCandidate,
              position: nextPosition,
            };
            await database.mealPlanEntries.add(record);
            return record;
          },
        );

        notifier.notify({
          table: 'mealPlanEntries',
          recordId: created.entryId,
          operation: 'create',
          revision: created.revision,
        });
        return created;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateEntry(
      entryId: string,
      expectedRevision: number,
      input: UpdateMealPlanEntryInput,
      options?: { now?: IsoTimestamp },
    ): Promise<MealPlanEntryRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, entryId, 'mealPlanEntries.entryId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.mealPlanEntries, async () => {
          const existing = await database.mealPlanEntries.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('mealPlanEntries', validId);
          }
          assertExpectedRevision('mealPlanEntries', validId, expectedRevision, existing.revision);

          const targetDay = input.day ?? existing.day;
          const targetSlot = input.mealSlot ?? existing.mealSlot;

          if (targetDay !== existing.day || targetSlot !== existing.mealSlot) {
            const slotRows = await database.mealPlanEntries
              .where('[day+mealSlot]')
              .equals([targetDay, targetSlot])
              .toArray();
            const activeOthers = slotRows.filter(
              (r) => r.entryId !== validId && r.deletedAt === null,
            );
            if (
              existing.recipeId !== null &&
              activeOthers.some((r) => r.recipeId === existing.recipeId)
            ) {
              throw new ConstraintViolationError(
                'mealPlanEntries',
                'unique_active_recipe_in_slot',
                `Recipe ${existing.recipeId} is already planned in ${targetDay} ${targetSlot}.`,
              );
            }
            if (
              existing.customMealId !== null &&
              activeOthers.some((r) => r.customMealId === existing.customMealId)
            ) {
              throw new ConstraintViolationError(
                'mealPlanEntries',
                'unique_active_custom_meal_in_slot',
                `Custom meal ${existing.customMealId} is already planned in ${targetDay} ${targetSlot}.`,
              );
            }
          }

          const candidate = validateOrThrow(
            mealPlanEntryRecordSchema,
            {
              ...existing,
              day: targetDay,
              mealSlot: targetSlot,
              servings: input.servings !== undefined ? input.servings : existing.servings,
              position: input.position !== undefined ? input.position : existing.position,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'mealPlanEntries.update',
          );
          await database.mealPlanEntries.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'mealPlanEntries',
          recordId: updated.entryId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Atomically reorders all active entries in one day+slot within one transaction (§13.1). */
    async reorderSlot(
      day: MealPlanDay,
      mealSlot: MealSlot,
      orderedItems: readonly ReorderSlotItem[],
      options?: { now?: IsoTimestamp },
    ): Promise<MealPlanEntryRecord[]> {
      const validDay = validateOrThrow(mealPlanDaySchema, day, 'mealPlanEntries.day');
      const validSlot = validateOrThrow(mealSlotSchema, mealSlot, 'mealPlanEntries.mealSlot');
      const now = options?.now ?? nowIsoTimestamp();

      const seenIds = new Set<string>();
      for (const item of orderedItems) {
        validateOrThrow(nonEmptyIdSchema, item.entryId, 'reorderSlot.entryId');
        if (seenIds.has(item.entryId)) {
          throw new ConstraintViolationError(
            'mealPlanEntries',
            'duplicate_reorder_entry',
            `Duplicate entryId in reorder request: ${item.entryId}`,
          );
        }
        seenIds.add(item.entryId);
      }

      try {
        const updatedEntries = await database.transaction(
          'rw',
          database.mealPlanEntries,
          async () => {
            const slotRows = await database.mealPlanEntries
              .where('[day+mealSlot]')
              .equals([validDay, validSlot])
              .toArray();
            const activeMap = new Map(
              slotRows.filter((r) => r.deletedAt === null).map((r) => [r.entryId, r]),
            );

            if (activeMap.size !== orderedItems.length) {
              throw new ConstraintViolationError(
                'mealPlanEntries',
                'reorder_slot_mismatch',
                `Reorder item count (${orderedItems.length}) does not match active entries (${activeMap.size}) in ${validDay} ${validSlot}.`,
              );
            }

            const results: MealPlanEntryRecord[] = [];
            for (let index = 0; index < orderedItems.length; index++) {
              const item = orderedItems[index]!;
              const existing = activeMap.get(item.entryId);
              if (!existing) {
                throw new RecordNotFoundError('mealPlanEntries', item.entryId);
              }
              assertExpectedRevision(
                'mealPlanEntries',
                item.entryId,
                item.expectedRevision,
                existing.revision,
              );

              const updated = validateOrThrow(
                mealPlanEntryRecordSchema,
                {
                  ...existing,
                  position: index,
                  updatedAt: now,
                  revision: nextRevision(existing.revision),
                },
                'mealPlanEntries.reorder',
              );
              await database.mealPlanEntries.put(updated);
              results.push(updated);
            }
            return results;
          },
        );

        for (const entry of updatedEntries) {
          notifier.notify({
            table: 'mealPlanEntries',
            recordId: entry.entryId,
            operation: 'update',
            revision: entry.revision,
          });
        }
        return updatedEntries;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Soft-deletes only the planner entry; preserves customMeal definition (§13.2). */
    async removeEntry(
      entryId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: MealPlanEntryRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, entryId, 'mealPlanEntries.entryId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.mealPlanEntries,
          database.recentlyDeleted,
          async () => {
            const existing = await database.mealPlanEntries.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('mealPlanEntries', validId);
            }
            assertExpectedRevision('mealPlanEntries', validId, expectedRevision, existing.revision);

            const updated = validateOrThrow(
              mealPlanEntryRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'mealPlanEntries.softDelete',
            );
            await database.mealPlanEntries.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'mealPlanEntries',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'mealPlanEntries',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Soft-deletes all active mealPlanEntries for 30 days in one atomic transaction
     * while preserving all customMeals definitions and weekday structure (§13.2).
     */
    async clearPlanner(options?: {
      now?: IsoTimestamp;
    }): Promise<{ groupId: string; deletedRecordIds: string[]; clearedCount: number }> {
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.mealPlanEntries,
          database.recentlyDeleted,
          async () => {
            const allEntries = await database.mealPlanEntries.toArray();
            const activeEntries = allEntries.filter((e) => e.deletedAt === null);
            const groupId = generateRecordId('grp');
            const deletedRecordIds: string[] = [];
            const affectedEntries: Array<{ entryId: string; revision: number }> = [];

            for (const entry of activeEntries) {
              const updated = validateOrThrow(
                mealPlanEntryRecordSchema,
                {
                  ...entry,
                  updatedAt: now,
                  deletedAt: now,
                  revision: nextRevision(entry.revision),
                },
                'mealPlanEntries.clearPlanner',
              );
              await database.mealPlanEntries.put(updated);

              const deletedRec = buildRecentlyDeletedRecord({
                groupId,
                parentDeletedRecordId: null,
                originalTable: 'mealPlanEntries',
                originalRecordId: entry.entryId,
                recordSnapshot: { ...entry },
                deletedAt: now,
              });
              await database.recentlyDeleted.add(deletedRec);
              deletedRecordIds.push(deletedRec.deletedRecordId);
              affectedEntries.push({ entryId: entry.entryId, revision: updated.revision });
            }

            return {
              groupId,
              deletedRecordIds,
              clearedCount: activeEntries.length,
              affectedEntries,
            };
          },
        );

        for (const entry of result.affectedEntries) {
          notifier.notify({
            table: 'mealPlanEntries',
            recordId: entry.entryId,
            operation: 'soft_delete',
            revision: entry.revision,
          });
        }
        return {
          groupId: result.groupId,
          deletedRecordIds: result.deletedRecordIds,
          clearedCount: result.clearedCount,
        };
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Restores all eligible planner entries from a clearPlanner() deletion group (D15). */
    async restoreClearedPlanner(
      groupId: string,
      options?: { now?: IsoTimestamp },
    ): Promise<RestoreOperationResult> {
      return restoreRecentlyDeletedGroup(database, groupId, {
        now: options?.now,
        notifier,
      });
    },
  };
}

export const mealPlannerRepository = createMealPlannerRepository();
