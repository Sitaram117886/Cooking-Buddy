import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { ConstraintViolationError, normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import {
  nonEmptyIdSchema,
  personalRatingRecordSchema,
  ratingSchema,
  validateOrThrow,
} from '../schemas';
import type { IsoTimestamp, PersonalRatingRecord } from '../types';

export function createPersonalRatingsRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Lists all active overall personal ratings newest-updated first with deterministic tie-break (S8-D3). */
    async listAllActive(): Promise<PersonalRatingRecord[]> {
      try {
        const rows = await database.personalRatings.toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort(
            (a, b) =>
              b.updatedAt.localeCompare(a.updatedAt) ||
              a.recipeId.localeCompare(b.recipeId) ||
              a.ratingId.localeCompare(b.ratingId),
          );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getActiveByRecipeId(recipeId: string): Promise<PersonalRatingRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'personalRatings.recipeId');
      try {
        const rows = await database.personalRatings.where('recipeId').equals(validId).toArray();
        return rows.find((r) => r.deletedAt === null);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Enforces at most one active overall personal rating per recipe (Blueprint §12.1).
     * When updating an existing active rating, expectedRevision must match (D05).
     */
    async setRating(
      recipeId: string,
      rating: number,
      options?: { expectedRevision?: number; now?: IsoTimestamp },
    ): Promise<PersonalRatingRecord> {
      const validRecipeId = validateOrThrow(nonEmptyIdSchema, recipeId, 'personalRatings.recipeId');
      const validRating = validateOrThrow(ratingSchema, rating, 'personalRatings.rating');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        let operation: 'create' | 'update' = 'create';
        const saved = await database.transaction('rw', database.personalRatings, async () => {
          const rows = await database.personalRatings
            .where('recipeId')
            .equals(validRecipeId)
            .toArray();
          const active = rows.find((r) => r.deletedAt === null);

          if (active) {
            if (options?.expectedRevision === undefined) {
              throw new ConstraintViolationError(
                'personalRatings',
                'unique_active_personal_rating',
                `An active rating already exists for recipe ${validRecipeId}. Pass expectedRevision to update it.`,
              );
            }
            assertExpectedRevision(
              'personalRatings',
              active.ratingId,
              options.expectedRevision,
              active.revision,
            );
            operation = 'update';
            const updated = validateOrThrow(
              personalRatingRecordSchema,
              {
                ...active,
                rating: validRating,
                updatedAt: now,
                revision: nextRevision(active.revision),
              },
              'personalRatings.update',
            );
            await database.personalRatings.put(updated);
            return updated;
          }

          const created = validateOrThrow(
            personalRatingRecordSchema,
            {
              ratingId: generateRecordId('rate'),
              recipeId: validRecipeId,
              rating: validRating,
              createdAt: now,
              updatedAt: now,
              deletedAt: null,
              revision: 1,
            },
            'personalRatings.create',
          );
          await database.personalRatings.add(created);
          return created;
        });

        notifier.notify({
          table: 'personalRatings',
          recordId: saved.ratingId,
          operation,
          revision: saved.revision,
        });
        return saved;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async softDeleteRating(
      ratingId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: PersonalRatingRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, ratingId, 'personalRatings.ratingId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.personalRatings,
          database.recentlyDeleted,
          async () => {
            const existing = await database.personalRatings.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('personalRatings', validId);
            }
            assertExpectedRevision('personalRatings', validId, expectedRevision, existing.revision);

            const updated = validateOrThrow(
              personalRatingRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'personalRatings.softDelete',
            );
            await database.personalRatings.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'personalRatings',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'personalRatings',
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

export const personalRatingsRepository = createPersonalRatingsRepository();
