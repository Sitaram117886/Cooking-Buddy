import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import { favouriteRecordSchema, nonEmptyIdSchema, validateOrThrow } from '../schemas';
import type { FavouriteRecord, IsoTimestamp } from '../types';

export function createFavouritesRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Lists active favourites newest-updated first (S8-D7: restored re-favourites rise to top while preserving createdAt). */
    async listActive(): Promise<FavouriteRecord[]> {
      try {
        const all = await database.favourites.toArray();
        return all
          .filter((row) => row.deletedAt === null)
          .sort(
            (a, b) =>
              b.updatedAt.localeCompare(a.updatedAt) || a.recipeId.localeCompare(b.recipeId),
          );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getByRecipeId(recipeId: string): Promise<FavouriteRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'favourites.recipeId');
      try {
        const row = await database.favourites.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Enforces one favourite record per recipe (Blueprint §12.1).
     * Re-favouriting a soft-deleted record restores it and removes its recentlyDeleted entry.
     */
    async addFavourite(
      recipeId: string,
      options?: { now?: IsoTimestamp },
    ): Promise<FavouriteRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'favourites.recipeId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const { saved, operation } = await database.transaction(
          'rw',
          database.favourites,
          database.recentlyDeleted,
          async (): Promise<{
            saved: FavouriteRecord;
            operation: 'create' | 'restore' | 'noop';
          }> => {
            const existing = await database.favourites.get(validId);
            if (existing) {
              if (existing.deletedAt === null) {
                return { saved: existing, operation: 'noop' };
              }
              const restored = validateOrThrow(
                favouriteRecordSchema,
                {
                  ...existing,
                  updatedAt: now,
                  deletedAt: null,
                  revision: nextRevision(existing.revision),
                },
                'favourites.restore',
              );
              await database.favourites.put(restored);
              const deletedEntries = await database.recentlyDeleted
                .where('originalRecordId')
                .equals(validId)
                .toArray();
              for (const entry of deletedEntries) {
                if (entry.originalTable === 'favourites') {
                  await database.recentlyDeleted.delete(entry.deletedRecordId);
                }
              }
              return { saved: restored, operation: 'restore' };
            }

            const created = validateOrThrow(
              favouriteRecordSchema,
              {
                recipeId: validId,
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
                revision: 1,
              },
              'favourites.create',
            );
            await database.favourites.add(created);
            return { saved: created, operation: 'create' };
          },
        );

        if (operation !== 'noop') {
          notifier.notify({
            table: 'favourites',
            recordId: saved.recipeId,
            operation,
            revision: saved.revision,
          });
        }
        return saved;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async removeFavourite(
      recipeId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: FavouriteRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'favourites.recipeId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.favourites,
          database.recentlyDeleted,
          async () => {
            const existing = await database.favourites.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('favourites', validId);
            }
            assertExpectedRevision('favourites', validId, expectedRevision, existing.revision);

            const updated = validateOrThrow(
              favouriteRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'favourites.softDelete',
            );
            await database.favourites.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'favourites',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'favourites',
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

export const favouritesRepository = createFavouritesRepository();
