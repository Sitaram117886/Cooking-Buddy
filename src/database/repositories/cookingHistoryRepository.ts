import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import {
  cookingHistoryRecordSchema,
  nonEmptyIdSchema,
  ratingSchema,
  sessionNoteRecordSchema,
  validateOrThrow,
} from '../schemas';
import type { CookingHistoryRecord, IsoTimestamp } from '../types';

export function createCookingHistoryRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    /** Returns active cooking history entries newest first (Blueprint §5.5, §9). */
    async listActiveNewestFirst(): Promise<CookingHistoryRecord[]> {
      try {
        const rows = await database.cookingHistory.toArray();
        return rows
          .filter((h) => h.deletedAt === null)
          .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listByRecipeId(recipeId: string): Promise<CookingHistoryRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'cookingHistory.recipeId');
      try {
        const rows = await database.cookingHistory.where('recipeId').equals(validId).toArray();
        return rows
          .filter((h) => h.deletedAt === null)
          .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getById(historyId: string): Promise<CookingHistoryRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, historyId, 'cookingHistory.historyId');
      try {
        const row = await database.cookingHistory.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * UX-D1 post-completion enrichment: updates the optional 1-5 rating on an existing
     * cookingHistory entry without creating a duplicate row or touching recipe-wide personalRatings.
     */
    async updatePersonalRating(
      historyId: string,
      expectedRevision: number,
      personalRating: number | null,
      options?: { now?: IsoTimestamp },
    ): Promise<CookingHistoryRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, historyId, 'cookingHistory.historyId');
      if (personalRating !== null) {
        validateOrThrow(ratingSchema, personalRating, 'cookingHistory.personalRating');
      }
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.cookingHistory, async () => {
          const existing = await database.cookingHistory.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('cookingHistory', validId);
          }
          assertExpectedRevision('cookingHistory', validId, expectedRevision, existing.revision);

          const next = validateOrThrow(
            cookingHistoryRecordSchema,
            {
              ...existing,
              personalRating,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'cookingHistory.updatePersonalRating',
          );
          await database.cookingHistory.put(next);
          return next;
        });

        notifier.notify({
          table: 'cookingHistory',
          recordId: validId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Soft-deletes a history entry and its associated sessionNotes atomically (Blueprint §13.2).
     * Retains the underlying cookingSessions record, recipe-wide personalNotes, and personalRatings.
     */
    async softDeleteHistoryEntry(
      historyId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      deletedRecordId: string;
      dependentDeletedRecordIds: string[];
      record: CookingHistoryRecord;
    }> {
      const validId = validateOrThrow(nonEmptyIdSchema, historyId, 'cookingHistory.historyId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.cookingHistory,
          database.sessionNotes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.cookingHistory.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('cookingHistory', validId);
            }
            assertExpectedRevision('cookingHistory', validId, expectedRevision, existing.revision);

            const updatedHistory = validateOrThrow(
              cookingHistoryRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'cookingHistory.softDelete',
            );
            await database.cookingHistory.put(updatedHistory);

            const groupId = generateRecordId('grp');
            const parentDeleted = buildRecentlyDeletedRecord({
              groupId,
              parentDeletedRecordId: null,
              originalTable: 'cookingHistory',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(parentDeleted);

            const linkedNotes = await database.sessionNotes
              .where('historyId')
              .equals(validId)
              .toArray();
            const dependentDeletedRecordIds: string[] = [];
            const affectedNotes: Array<{ noteId: string; revision: number }> = [];

            for (const note of linkedNotes) {
              if (note.deletedAt !== null) {
                continue;
              }
              const updatedNote = validateOrThrow(
                sessionNoteRecordSchema,
                {
                  ...note,
                  updatedAt: now,
                  deletedAt: now,
                  revision: nextRevision(note.revision),
                },
                'sessionNotes.cascadeSoftDelete',
              );
              await database.sessionNotes.put(updatedNote);

              const depDeleted = buildRecentlyDeletedRecord({
                groupId,
                parentDeletedRecordId: parentDeleted.deletedRecordId,
                originalTable: 'sessionNotes',
                originalRecordId: note.noteId,
                recordSnapshot: { ...note },
                deletedAt: now,
              });
              await database.recentlyDeleted.add(depDeleted);
              dependentDeletedRecordIds.push(depDeleted.deletedRecordId);
              affectedNotes.push({ noteId: note.noteId, revision: updatedNote.revision });
            }

            return {
              deletedRecordId: parentDeleted.deletedRecordId,
              dependentDeletedRecordIds,
              record: updatedHistory,
              affectedNotes,
            };
          },
        );

        notifier.notify({
          table: 'cookingHistory',
          recordId: validId,
          operation: 'soft_delete',
          revision: result.record.revision,
        });
        for (const note of result.affectedNotes) {
          notifier.notify({
            table: 'sessionNotes',
            recordId: note.noteId,
            operation: 'soft_delete',
            revision: note.revision,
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
  };
}

export const cookingHistoryRepository = createCookingHistoryRepository();
