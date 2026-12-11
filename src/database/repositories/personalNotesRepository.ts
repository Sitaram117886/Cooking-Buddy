import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import { normalizeDatabaseError, RecordNotFoundError } from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import { nonEmptyIdSchema, personalNoteRecordSchema, validateOrThrow } from '../schemas';
import type { IsoTimestamp, PersonalNoteRecord } from '../types';

export function createPersonalNotesRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    async listByRecipeId(recipeId: string): Promise<PersonalNoteRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'personalNotes.recipeId');
      try {
        const rows = await database.personalNotes.where('recipeId').equals(validId).toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listAllActive(): Promise<PersonalNoteRecord[]> {
      try {
        const rows = await database.personalNotes.toArray();
        return rows
          .filter((r) => r.deletedAt === null)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async createNote(
      recipeId: string,
      content: string,
      options?: { now?: IsoTimestamp },
    ): Promise<PersonalNoteRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const record = validateOrThrow(
        personalNoteRecordSchema,
        {
          noteId: generateRecordId('pnote'),
          recipeId,
          content,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          revision: 1,
        },
        'personalNotes.create',
      );

      try {
        await database.personalNotes.add(record);
        notifier.notify({
          table: 'personalNotes',
          recordId: record.noteId,
          operation: 'create',
          revision: record.revision,
        });
        return record;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Note edit preserves createdAt and updates updatedAt + revision (§13.1, D05). */
    async updateNote(
      noteId: string,
      expectedRevision: number,
      content: string,
      options?: { now?: IsoTimestamp },
    ): Promise<PersonalNoteRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, noteId, 'personalNotes.noteId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.personalNotes, async () => {
          const existing = await database.personalNotes.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('personalNotes', validId);
          }
          assertExpectedRevision('personalNotes', validId, expectedRevision, existing.revision);

          const candidate = validateOrThrow(
            personalNoteRecordSchema,
            {
              ...existing,
              content,
              updatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'personalNotes.update',
          );
          await database.personalNotes.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'personalNotes',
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
      options?: { now?: IsoTimestamp },
    ): Promise<{ deletedRecordId: string; record: PersonalNoteRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, noteId, 'personalNotes.noteId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.personalNotes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.personalNotes.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('personalNotes', validId);
            }
            assertExpectedRevision('personalNotes', validId, expectedRevision, existing.revision);

            const updated = validateOrThrow(
              personalNoteRecordSchema,
              {
                ...existing,
                updatedAt: now,
                deletedAt: now,
                revision: nextRevision(existing.revision),
              },
              'personalNotes.softDelete',
            );
            await database.personalNotes.put(updated);

            const deletedEntry = buildRecentlyDeletedRecord({
              groupId: generateRecordId('grp'),
              parentDeletedRecordId: null,
              originalTable: 'personalNotes',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(deletedEntry);
            return { deletedRecordId: deletedEntry.deletedRecordId, record: updated };
          },
        );

        notifier.notify({
          table: 'personalNotes',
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

export const personalNotesRepository = createPersonalNotesRepository();
