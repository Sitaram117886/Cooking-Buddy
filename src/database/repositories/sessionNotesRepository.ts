import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { ConstraintViolationError, normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import { nonEmptyIdSchema, sessionNoteRecordSchema, validateOrThrow } from '../schemas';
import type { ExpectedSessionOwner, IsoTimestamp, SessionNoteRecord } from '../types';
import { assertSessionOwnershipInTransaction } from './cookingSessionsRepository';

export function createSessionNotesRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    async listBySessionId(sessionId: string): Promise<SessionNoteRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'sessionNotes.sessionId');
      try {
        const rows = await database.sessionNotes.where('sessionId').equals(validId).toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listByHistoryId(historyId: string): Promise<SessionNoteRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, historyId, 'sessionNotes.historyId');
      try {
        const rows = await database.sessionNotes.where('historyId').equals(validId).toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort(
            (a, b) => a.createdAt.localeCompare(b.createdAt) || a.noteId.localeCompare(b.noteId),
          );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Lists all active session notes linked to a completed cookingHistory entry (excludes unlinked active-session notes). */
    async listAllActiveLinkedToHistory(): Promise<SessionNoteRecord[]> {
      try {
        const rows = await database.sessionNotes.toArray();
        return rows
          .filter((r) => r.deletedAt === null && r.historyId !== null)
          .sort(
            (a, b) => a.createdAt.localeCompare(b.createdAt) || a.noteId.localeCompare(b.noteId),
          );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async createNote(
      params: { sessionId: string; historyId?: string | null; content: string },
      options?: { now?: IsoTimestamp; expectedOwner?: ExpectedSessionOwner },
    ): Promise<SessionNoteRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const candidate = validateOrThrow(
        sessionNoteRecordSchema,
        {
          noteId: generateRecordId('snote'),
          sessionId: params.sessionId,
          historyId: params.historyId ?? null,
          content: params.content,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'sessionNotes.create',
      );

      try {
        const created = await database.transaction(
          'rw',
          [
            database.databaseMetadata,
            database.cookingSessions,
            database.cookingHistory,
            database.sessionNotes,
          ],
          async () => {
            if (options?.expectedOwner) {
              await assertSessionOwnershipInTransaction(
                database,
                candidate.sessionId,
                options.expectedOwner,
              );
            }
            const session = await database.cookingSessions.get(candidate.sessionId);
            if (!session || session.deletedAt !== null) {
              throw new ConstraintViolationError(
                'sessionNotes',
                'active_parent_session',
                `Cannot attach session note to missing or deleted session: ${candidate.sessionId}`,
              );
            }
            if (candidate.historyId !== null) {
              const history = await database.cookingHistory.get(candidate.historyId);
              if (!history || history.deletedAt !== null) {
                throw new ConstraintViolationError(
                  'sessionNotes',
                  'active_parent_history',
                  `Cannot attach session note to missing or deleted history: ${candidate.historyId}`,
                );
              }
            }
            await database.sessionNotes.add(candidate);
            return candidate;
          },
        );

        notifier.notify({
          table: 'sessionNotes',
          recordId: created.noteId,
          operation: 'create',
          revision: created.revision,
        });
        return created;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async updateNote(
      noteId: string,
      expectedRevision: number,
      content: string,
      options?: { now?: IsoTimestamp; expectedOwner?: ExpectedSessionOwner },
    ): Promise<SessionNoteRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, noteId, 'sessionNotes.noteId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction(
          'rw',
          [database.databaseMetadata, database.sessionNotes],
          async () => {
            const existing = await database.sessionNotes.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('sessionNotes', validId);
            }
            if (options?.expectedOwner) {
              await assertSessionOwnershipInTransaction(
                database,
                existing.sessionId,
                options.expectedOwner,
              );
            }
            assertExpectedRevision('sessionNotes', validId, expectedRevision, existing.revision);

            const candidate = validateOrThrow(
              sessionNoteRecordSchema,
              {
                ...existing,
                content,
                updatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'sessionNotes.update',
            );
            await database.sessionNotes.put(candidate);
            return candidate;
          },
        );

        notifier.notify({
          table: 'sessionNotes',
          recordId: updated.noteId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async softDeleteNote(
      noteId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp; expectedOwner?: ExpectedSessionOwner },
    ): Promise<{ deletedRecordId: string; record: SessionNoteRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, noteId, 'sessionNotes.noteId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          [database.databaseMetadata, database.sessionNotes, database.recentlyDeleted],
          async () => {
            const existing = await database.sessionNotes.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('sessionNotes', validId);
            }
            if (options?.expectedOwner) {
              await assertSessionOwnershipInTransaction(
                database,
                existing.sessionId,
                options.expectedOwner,
              );
            }
            assertExpectedRevision('sessionNotes', validId, expectedRevision, existing.revision);

            const updated = validateOrThrow(
              sessionNoteRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'sessionNotes.softDelete',
            );
            await database.sessionNotes.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'sessionNotes',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'sessionNotes',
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

export const sessionNotesRepository = createSessionNotesRepository();
