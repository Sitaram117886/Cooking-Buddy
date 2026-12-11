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
  cookingHistoryRecordSchema,
  cookingSessionRecipeSnapshotSchema,
  cookingSessionRecordSchema,
  nonEmptyIdSchema,
  ratingSchema,
  revisionSchema,
  servingsSchema,
  sessionNoteRecordSchema,
  taskStateRecordSchema,
  timerStateRecordSchema,
  validateOrThrow,
} from '../schemas';
import type {
  CookingHistoryRecord,
  CookingSessionRecipeSnapshot,
  CookingSessionRecord,
  CookingSessionStatus,
  IsoTimestamp,
  TaskStateRecord,
  TimerStateRecord,
} from '../types';
import { z } from 'zod';

export interface StartCookingSessionInput {
  recipeId: string;
  servings: number;
  recipeSnapshot: CookingSessionRecipeSnapshot;
  taskStates?: Record<string, TaskStateRecord>;
  timerStates?: Record<string, TimerStateRecord>;
  currentTaskId?: string | null;
}

export interface AutosaveCookingSessionInput {
  status?: Exclude<CookingSessionStatus, 'Completed'>;
  servings?: number;
  pausedAt?: IsoTimestamp | null;
  activeDurationSeconds?: number;
  taskStates?: Record<string, TaskStateRecord>;
  timerStates?: Record<string, TimerStateRecord>;
  currentTaskId?: string | null;
}

export interface CompleteCookingSessionInput {
  activeDurationSeconds: number;
  taskStates?: Record<string, TaskStateRecord>;
  timerStates?: Record<string, TimerStateRecord>;
  personalRating?: number | null;
}

const taskStatesMapSchema = z.record(z.string(), taskStateRecordSchema);
const timerStatesMapSchema = z.record(z.string(), timerStateRecordSchema);

export function createCookingSessionsRepository(
  database: CookingBuddyDatabase = db,
  notifier: CrossTabChangeNotifier = dbChangeNotifier,
) {
  return {
    async getById(sessionId: string): Promise<CookingSessionRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      try {
        const row = await database.cookingSessions.get(validId);
        return row && row.deletedAt === null ? row : undefined;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async getActiveByRecipeId(recipeId: string): Promise<CookingSessionRecord | undefined> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'cookingSessions.recipeId');
      try {
        const rows = await database.cookingSessions.where('recipeId').equals(validId).toArray();
        return rows.find((s) => s.status === 'Active' && s.deletedAt === null);
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Lists non-deleted Active or Paused sessions for a recipe in deterministic priority order:
     * Active session first, then most recently updated Paused session (S6-D10).
     */
    async listActiveOrPausedByRecipeId(recipeId: string): Promise<CookingSessionRecord[]> {
      const validId = validateOrThrow(nonEmptyIdSchema, recipeId, 'cookingSessions.recipeId');
      try {
        const rows = await database.cookingSessions.where('recipeId').equals(validId).toArray();
        return rows
          .filter((s) => s.deletedAt === null && (s.status === 'Active' || s.status === 'Paused'))
          .sort((a, b) => {
            if (a.status !== b.status) {
              return a.status === 'Active' ? -1 : 1;
            }
            return (
              b.lastUpdatedAt.localeCompare(a.lastUpdatedAt) ||
              a.sessionId.localeCompare(b.sessionId)
            );
          });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Validates whether a requested sessionId can be safely resumed for `recipeId` (S6-D10).
     * Never throws on missing/invalid/mismatched/completed/deleted sessions.
     */
    async getResumableSession(
      sessionId: string,
      recipeId: string,
    ): Promise<
      | { status: 'valid'; session: CookingSessionRecord }
      | {
          status: 'invalid_or_unavailable';
          reason: 'invalid_id' | 'not_found' | 'recipe_mismatch' | 'not_resumable';
        }
    > {
      const parsedSessionId = nonEmptyIdSchema.safeParse(sessionId);
      const parsedRecipeId = nonEmptyIdSchema.safeParse(recipeId);
      if (!parsedSessionId.success || !parsedRecipeId.success) {
        return { status: 'invalid_or_unavailable', reason: 'invalid_id' };
      }

      try {
        const row = await database.cookingSessions.get(parsedSessionId.data);
        if (!row || row.deletedAt !== null) {
          return { status: 'invalid_or_unavailable', reason: 'not_found' };
        }
        if (row.recipeId !== parsedRecipeId.data) {
          return { status: 'invalid_or_unavailable', reason: 'recipe_mismatch' };
        }
        if (row.status !== 'Active' && row.status !== 'Paused') {
          return { status: 'invalid_or_unavailable', reason: 'not_resumable' };
        }
        return { status: 'valid', session: row };
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    async listNonDeleted(): Promise<CookingSessionRecord[]> {
      try {
        const rows = await database.cookingSessions.toArray();
        return rows
          .filter((s) => s.deletedAt === null)
          .sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Starts a new Cooking Studio session with an immutable recipe snapshot (D14).
     * Enforces at most one Active session per recipe atomically (Blueprint §12.1).
     */
    async startSession(
      input: StartCookingSessionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CookingSessionRecord> {
      const now = options?.now ?? nowIsoTimestamp();
      const validRecipeId = validateOrThrow(
        nonEmptyIdSchema,
        input.recipeId,
        'cookingSessions.recipeId',
      );
      const validServings = validateOrThrow(
        servingsSchema,
        input.servings,
        'cookingSessions.servings',
      );
      const validSnapshot = validateOrThrow(
        cookingSessionRecipeSnapshotSchema,
        structuredClone(input.recipeSnapshot),
        'cookingSessions.recipeSnapshot',
      );
      if (validSnapshot.recipeId !== validRecipeId) {
        throw new ConstraintViolationError(
          'cookingSessions',
          'snapshot_recipe_match',
          `Snapshot recipeId (${validSnapshot.recipeId}) must match session recipeId (${validRecipeId}).`,
        );
      }

      const defaultTaskStates: Record<string, TaskStateRecord> = {};
      if (input.taskStates) {
        Object.assign(
          defaultTaskStates,
          validateOrThrow(taskStatesMapSchema, input.taskStates, 'cookingSessions.taskStates'),
        );
      } else {
        for (const task of validSnapshot.tasks) {
          defaultTaskStates[task.taskId] = {
            taskId: task.taskId,
            status: task.dependsOn.length === 0 ? 'Ready' : 'Waiting',
            completedAt: null,
            skippedAt: null,
          };
        }
      }

      const validTimerStates = input.timerStates
        ? validateOrThrow(timerStatesMapSchema, input.timerStates, 'cookingSessions.timerStates')
        : {};

      const candidate = validateOrThrow(
        cookingSessionRecordSchema,
        {
          sessionId: generateRecordId('sess'),
          recipeId: validRecipeId,
          status: 'Active',
          servings: validServings,
          startedAt: now,
          lastUpdatedAt: now,
          pausedAt: null,
          completedAt: null,
          activeDurationSeconds: 0,
          taskStates: defaultTaskStates,
          timerStates: validTimerStates,
          currentTaskId:
            input.currentTaskId !== undefined
              ? input.currentTaskId
              : (validSnapshot.tasks[0]?.taskId ?? null),
          recipeSnapshot: validSnapshot,
          sessionDataVersion: 1,
          deletedAt: null,
          revision: 1,
        },
        'cookingSessions.create',
      );

      try {
        const created = await database.transaction('rw', database.cookingSessions, async () => {
          const existing = await database.cookingSessions
            .where('recipeId')
            .equals(validRecipeId)
            .toArray();
          if (existing.some((s) => s.status === 'Active' && s.deletedAt === null)) {
            throw new ConstraintViolationError(
              'cookingSessions',
              'unique_active_session_per_recipe',
              `An active cooking session already exists for recipe ${validRecipeId}.`,
            );
          }
          await database.cookingSessions.add(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'cookingSessions',
          recordId: created.sessionId,
          operation: 'create',
          revision: created.revision,
        });
        return created;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically autosaves session progress, task states, and timer states (Blueprint §13.1).
     * Enforces D05 optimistic revision check and D14 recipeSnapshot immutability.
     */
    async autosaveSession(
      sessionId: string,
      expectedRevision: number,
      input: AutosaveCookingSessionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<CookingSessionRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      const validExpectedRev = validateOrThrow(
        revisionSchema,
        expectedRevision,
        'cookingSessions.expectedRevision',
      );
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction('rw', database.cookingSessions, async () => {
          const existing = await database.cookingSessions.get(validId);
          if (!existing || existing.deletedAt !== null) {
            throw new RecordNotFoundError('cookingSessions', validId);
          }
          assertExpectedRevision('cookingSessions', validId, validExpectedRev, existing.revision);

          if (existing.status === 'Completed') {
            throw new ConstraintViolationError(
              'cookingSessions',
              'immutable_completed_session',
              `Completed cooking session ${validId} cannot be autosaved.`,
            );
          }

          const nextStatus = input.status ?? existing.status;
          if (nextStatus === 'Active' && existing.status !== 'Active') {
            const siblings = await database.cookingSessions
              .where('recipeId')
              .equals(existing.recipeId)
              .toArray();
            if (
              siblings.some(
                (s) => s.sessionId !== validId && s.status === 'Active' && s.deletedAt === null,
              )
            ) {
              throw new ConstraintViolationError(
                'cookingSessions',
                'unique_active_session_per_recipe',
                `Cannot resume session ${validId}: another active session exists for recipe ${existing.recipeId}.`,
              );
            }
          }

          // D14: existing.recipeSnapshot is strictly immutable after session creation.
          const candidate = validateOrThrow(
            cookingSessionRecordSchema,
            {
              ...existing,
              status: nextStatus,
              servings: input.servings ?? existing.servings,
              pausedAt: input.pausedAt !== undefined ? input.pausedAt : existing.pausedAt,
              activeDurationSeconds: input.activeDurationSeconds ?? existing.activeDurationSeconds,
              taskStates: input.taskStates ?? existing.taskStates,
              timerStates: input.timerStates ?? existing.timerStates,
              currentTaskId:
                input.currentTaskId !== undefined ? input.currentTaskId : existing.currentTaskId,
              recipeSnapshot: existing.recipeSnapshot,
              lastUpdatedAt: now,
              revision: nextRevision(existing.revision),
            },
            'cookingSessions.autosave',
          );
          await database.cookingSessions.put(candidate);
          return candidate;
        });

        notifier.notify({
          table: 'cookingSessions',
          recordId: updated.sessionId,
          operation: 'update',
          revision: updated.revision,
        });
        return updated;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Single atomic transaction (Blueprint §13.1):
     * marks session Completed, creates exactly one cookingHistory record, and links sessionNotes.
     * Any failure rolls back all changes completely.
     */
    async completeSession(
      sessionId: string,
      expectedRevision: number,
      input: CompleteCookingSessionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<{ session: CookingSessionRecord; history: CookingHistoryRecord }> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      const now = options?.now ?? nowIsoTimestamp();

      if (input.personalRating !== undefined && input.personalRating !== null) {
        validateOrThrow(ratingSchema, input.personalRating, 'cookingHistory.personalRating');
      }
      if (input.taskStates !== undefined) {
        validateOrThrow(taskStatesMapSchema, input.taskStates, 'cookingSessions.taskStates');
      }
      if (input.timerStates !== undefined) {
        validateOrThrow(timerStatesMapSchema, input.timerStates, 'cookingSessions.timerStates');
      }

      try {
        const result = await database.transaction(
          'rw',
          database.cookingSessions,
          database.cookingHistory,
          database.sessionNotes,
          async () => {
            const existing = await database.cookingSessions.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('cookingSessions', validId);
            }
            assertExpectedRevision('cookingSessions', validId, expectedRevision, existing.revision);

            if (existing.status === 'Completed') {
              throw new ConstraintViolationError(
                'cookingSessions',
                'session_already_completed',
                `Cooking session ${validId} is already completed.`,
              );
            }

            const existingHistory = await database.cookingHistory
              .where('sessionId')
              .equals(validId)
              .toArray();
            if (existingHistory.length > 0) {
              throw new ConstraintViolationError(
                'cookingHistory',
                'unique_history_per_session',
                `Cooking history entry already exists for session ${validId}.`,
              );
            }

            const completedSession = validateOrThrow(
              cookingSessionRecordSchema,
              {
                ...existing,
                status: 'Completed',
                completedAt: now,
                pausedAt: null,
                activeDurationSeconds: input.activeDurationSeconds,
                taskStates: input.taskStates ?? existing.taskStates,
                timerStates: input.timerStates ?? existing.timerStates,
                recipeSnapshot: existing.recipeSnapshot,
                lastUpdatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'cookingSessions.complete',
            );

            const historyRecord = validateOrThrow(
              cookingHistoryRecordSchema,
              {
                historyId: generateRecordId('hist'),
                sessionId: validId,
                recipeId: existing.recipeId,
                completedAt: now,
                servings: existing.servings,
                activeDurationSeconds: input.activeDurationSeconds,
                personalRating: input.personalRating ?? null,
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
                revision: 1,
              },
              'cookingHistory.create',
            );

            await database.cookingSessions.put(completedSession);
            await database.cookingHistory.add(historyRecord);

            const notes = await database.sessionNotes.where('sessionId').equals(validId).toArray();
            for (const note of notes) {
              if (note.deletedAt === null && note.historyId === null) {
                const linked = validateOrThrow(
                  sessionNoteRecordSchema,
                  {
                    ...note,
                    historyId: historyRecord.historyId,
                    updatedAt: now,
                    revision: nextRevision(note.revision),
                  },
                  'sessionNotes.linkHistory',
                );
                await database.sessionNotes.put(linked);
              }
            }

            return { session: completedSession, history: historyRecord };
          },
        );

        notifier.notify({
          table: 'cookingSessions',
          recordId: result.session.sessionId,
          operation: 'update',
          revision: result.session.revision,
        });
        notifier.notify({
          table: 'cookingHistory',
          recordId: result.history.historyId,
          operation: 'create',
          revision: result.history.revision,
        });
        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Soft-deletes a session (D01) and its active sessionNotes atomically (Blueprint §13.2, D15).
     * Never auto-deletes completed cookingHistory records.
     */
    async softDeleteSession(
      sessionId: string,
      expectedRevision: number,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      deletedRecordId: string;
      dependentDeletedRecordIds: string[];
      record: CookingSessionRecord;
    }> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          database.cookingSessions,
          database.sessionNotes,
          database.recentlyDeleted,
          async () => {
            const existing = await database.cookingSessions.get(validId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('cookingSessions', validId);
            }
            assertExpectedRevision('cookingSessions', validId, expectedRevision, existing.revision);

            // Blueprint §13.2: only unfinished/abandoned sessions may be soft-deleted.
            if (existing.status === 'Completed') {
              throw new ConstraintViolationError(
                'cookingSessions',
                'cannot_delete_completed_session',
                `Completed cooking session ${validId} cannot be deleted; delete the cooking history entry instead.`,
              );
            }

            const updatedSession = validateOrThrow(
              cookingSessionRecordSchema,
              {
                ...existing,
                deletedAt: now,
                lastUpdatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'cookingSessions.softDelete',
            );
            await database.cookingSessions.put(updatedSession);

            const groupId = generateRecordId('grp');
            const parentDeleted = buildRecentlyDeletedRecord({
              groupId,
              parentDeletedRecordId: null,
              originalTable: 'cookingSessions',
              originalRecordId: validId,
              recordSnapshot: { ...existing },
              deletedAt: now,
            });
            await database.recentlyDeleted.add(parentDeleted);

            const notes = await database.sessionNotes.where('sessionId').equals(validId).toArray();
            const dependentDeletedRecordIds: string[] = [];
            const affectedNotes: Array<{ noteId: string; revision: number }> = [];

            for (const note of notes) {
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
              record: updatedSession,
              affectedNotes,
            };
          },
        );

        notifier.notify({
          table: 'cookingSessions',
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

export const cookingSessionsRepository = createCookingSessionsRepository();
