import {
  assertExpectedRevision,
  dbChangeNotifier,
  nextRevision,
  type CrossTabChangeNotifier,
} from '../concurrency';
import { db, generateRecordId, nowIsoTimestamp, type CookingBuddyDatabase } from '../db';
import {
  ConstraintViolationError,
  normalizeDatabaseError,
  RecordNotFoundError,
  SessionOwnershipLostError,
  ValidationError,
} from '../errors';
import { buildRecentlyDeletedRecord } from '../recentlyDeleted';
import {
  cookingHistoryRecordSchema,
  cookingSessionOwnershipRecordSchema,
  cookingSessionRecipeSnapshotSchema,
  cookingSessionRecordSchema,
  expectedSessionOwnerSchema,
  nonEmptyIdSchema,
  ratingSchema,
  revisionSchema,
  sessionLockModeSchema,
  servingsSchema,
  sessionNoteRecordSchema,
  taskStateRecordSchema,
  timerStateRecordSchema,
  validateOrThrow,
} from '../schemas';
import {
  getSessionOwnershipMetadataKey,
  type CookingHistoryRecord,
  type CookingSessionOwnershipRecord,
  type CookingSessionRecipeSnapshot,
  type CookingSessionRecord,
  type CookingSessionStatus,
  type ExpectedSessionOwner,
  type IsoTimestamp,
  type SessionLockMode,
  type TaskStateRecord,
  type TimerStateRecord,
} from '../types';
import {
  InvalidInstructionSetError,
  validateSnapshotSteps,
} from '@/services/cooking/instructionEngine';
import { z } from 'zod';

export const DEFAULT_SESSION_LEASE_MS = 12_000;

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

export interface ClaimSessionOwnershipInput {
  sessionId: string;
  ownerTabId: string;
  lockMode: SessionLockMode;
  /** True only when the browser's exclusive Web Lock was actually acquired by this tab. */
  webLocksExclusiveConfirmed?: boolean;
  leaseDurationMs?: number;
  now?: IsoTimestamp;
}

export type ClaimSessionOwnershipResult =
  | {
      readonly acquired: true;
      readonly ownership: CookingSessionOwnershipRecord;
      readonly session: CookingSessionRecord;
    }
  | {
      readonly acquired: false;
      readonly currentOwner: CookingSessionOwnershipRecord;
      readonly session: CookingSessionRecord;
    };

export type RenewSessionOwnershipResult =
  | {
      readonly renewed: true;
      readonly ownership: CookingSessionOwnershipRecord;
    }
  | {
      readonly renewed: false;
      readonly currentOwner: CookingSessionOwnershipRecord | null;
    };

const taskStatesMapSchema = z.record(z.string(), taskStateRecordSchema);
const timerStatesMapSchema = z.record(z.string(), timerStateRecordSchema);

function addMsIso(iso: IsoTimestamp, deltaMs: number): IsoTimestamp {
  return new Date(Date.parse(iso) + deltaMs).toISOString();
}

function parseOwnershipMetadata(value: unknown): CookingSessionOwnershipRecord | null {
  const parsed = cookingSessionOwnershipRecordSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function assertSessionOwnershipInTransaction(
  database: CookingBuddyDatabase,
  sessionId: string,
  expectedOwner: ExpectedSessionOwner,
): Promise<CookingSessionOwnershipRecord> {
  const validExpected = validateOrThrow(
    expectedSessionOwnerSchema,
    expectedOwner,
    'cookingSessions.expectedOwner',
  );
  const meta = await database.databaseMetadata.get(getSessionOwnershipMetadataKey(sessionId));
  const stored = meta ? parseOwnershipMetadata(meta.value) : null;

  if (
    !stored ||
    stored.releasedAt !== null ||
    stored.ownerTabId !== validExpected.ownerTabId ||
    stored.fencingToken !== validExpected.fencingToken
  ) {
    throw new SessionOwnershipLostError({
      sessionId,
      expectedOwnerTabId: validExpected.ownerTabId,
      expectedFencingToken: validExpected.fencingToken,
      actualOwnerTabId: stored?.releasedAt === null ? stored.ownerTabId : null,
      actualFencingToken: stored?.fencingToken ?? null,
    });
  }

  return stored;
}

function validateSnapshotStepsOrThrow(snapshot: CookingSessionRecipeSnapshot): void {
  try {
    validateSnapshotSteps(snapshot.steps);
  } catch (error) {
    if (error instanceof InvalidInstructionSetError) {
      throw new ValidationError(
        `Invalid instruction steps in cookingSessions.recipeSnapshot: ${error.message}`,
        error.details.length > 0 ? error.details : [error.message],
        error,
      );
    }
    throw error;
  }
}

function pauseRunningTimersMap(
  timerStates: Record<string, TimerStateRecord>,
  now: IsoTimestamp,
): Record<string, TimerStateRecord> {
  const paused: Record<string, TimerStateRecord> = {};
  for (const [id, timer] of Object.entries(timerStates)) {
    paused[id] =
      timer.status === 'Running'
        ? {
            ...timer,
            status: 'Paused',
            lastSavedAt: now,
          }
        : timer;
  }
  return paused;
}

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
     * Returns the most recently updated non-deleted `Active` cooking session across all recipes,
     * or `null` when no active cooking session exists. Uses the existing indexed `status` field.
     */
    async getMostRecentActiveSession(): Promise<CookingSessionRecord | null> {
      try {
        const rows = await database.cookingSessions.where('status').equals('Active').toArray();
        const active = rows
          .filter((s) => s.deletedAt === null)
          .sort(
            (a, b) =>
              b.lastUpdatedAt.localeCompare(a.lastUpdatedAt) ||
              a.sessionId.localeCompare(b.sessionId),
          );
        return active[0] ?? null;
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

    /** Reads the authoritative D12 ownership / fencing token record for a session. */
    async getSessionOwnership(sessionId: string): Promise<CookingSessionOwnershipRecord | null> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      try {
        const meta = await database.databaseMetadata.get(getSessionOwnershipMetadataKey(validId));
        return meta ? parseOwnershipMetadata(meta.value) : null;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically claims or renews authoritative D12 session ownership inside one serializable
     * IndexedDB `rw` transaction over `[databaseMetadata, cookingSessions]`, advancing the
     * monotonic `fencingToken` whenever ownership changes and returning the latest session row.
     */
    async claimSessionOwnership(
      input: ClaimSessionOwnershipInput,
    ): Promise<ClaimSessionOwnershipResult> {
      const validSessionId = validateOrThrow(
        nonEmptyIdSchema,
        input.sessionId,
        'cookingSessions.sessionId',
      );
      const validOwnerTabId = validateOrThrow(
        nonEmptyIdSchema,
        input.ownerTabId,
        'cookingSessions.ownerTabId',
      );
      const validLockMode = validateOrThrow(
        sessionLockModeSchema,
        input.lockMode,
        'cookingSessions.lockMode',
      );
      const leaseDurationMs = input.leaseDurationMs ?? DEFAULT_SESSION_LEASE_MS;
      const now = input.now ?? nowIsoTimestamp();
      const nowMs = Date.parse(now);
      const ownerKey = getSessionOwnershipMetadataKey(validSessionId);

      try {
        return await database.transaction(
          'rw',
          [database.databaseMetadata, database.cookingSessions],
          async () => {
            const session = await database.cookingSessions.get(validSessionId);
            if (!session || session.deletedAt !== null) {
              throw new RecordNotFoundError('cookingSessions', validSessionId);
            }

            const existingMeta = await database.databaseMetadata.get(ownerKey);
            const existingOwner = existingMeta ? parseOwnershipMetadata(existingMeta.value) : null;

            const isHeldByOther =
              existingOwner !== null &&
              existingOwner.releasedAt === null &&
              existingOwner.ownerTabId !== validOwnerTabId;

            if (isHeldByOther) {
              const leaseExpired = nowMs >= Date.parse(existingOwner.leaseExpiresAt);
              const priorWebLockReleased =
                input.webLocksExclusiveConfirmed === true && existingOwner.lockMode === 'web_locks';

              if (!leaseExpired && !priorWebLockReleased) {
                return {
                  acquired: false,
                  currentOwner: existingOwner,
                  session,
                };
              }
            }

            const sameActiveOwner =
              existingOwner !== null &&
              existingOwner.releasedAt === null &&
              existingOwner.ownerTabId === validOwnerTabId;

            const nextToken = sameActiveOwner
              ? existingOwner.fencingToken
              : (existingOwner?.fencingToken ?? 0) + 1;

            const nextOwnership = validateOrThrow(
              cookingSessionOwnershipRecordSchema,
              {
                sessionId: validSessionId,
                ownerTabId: validOwnerTabId,
                fencingToken: nextToken,
                acquiredAt: sameActiveOwner ? existingOwner.acquiredAt : now,
                heartbeatAt: now,
                leaseExpiresAt: addMsIso(now, leaseDurationMs),
                lockMode: validLockMode,
                releasedAt: null,
              },
              'cookingSessions.ownership',
            );

            await database.databaseMetadata.put({
              key: ownerKey,
              value: nextOwnership,
              updatedAt: now,
            });

            return {
              acquired: true,
              ownership: nextOwnership,
              session,
            };
          },
        );
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Renews the heartbeat & lease TTL only if `(ownerTabId, fencingToken)` still owns the session. */
    async renewSessionOwnership(params: {
      sessionId: string;
      ownerTabId: string;
      fencingToken: number;
      leaseDurationMs?: number;
      now?: IsoTimestamp;
    }): Promise<RenewSessionOwnershipResult> {
      const validSessionId = validateOrThrow(
        nonEmptyIdSchema,
        params.sessionId,
        'cookingSessions.sessionId',
      );
      const validExpected = validateOrThrow(
        expectedSessionOwnerSchema,
        { ownerTabId: params.ownerTabId, fencingToken: params.fencingToken },
        'cookingSessions.expectedOwner',
      );
      const leaseDurationMs = params.leaseDurationMs ?? DEFAULT_SESSION_LEASE_MS;
      const now = params.now ?? nowIsoTimestamp();
      const ownerKey = getSessionOwnershipMetadataKey(validSessionId);

      try {
        return await database.transaction('rw', database.databaseMetadata, async () => {
          const meta = await database.databaseMetadata.get(ownerKey);
          const stored = meta ? parseOwnershipMetadata(meta.value) : null;
          if (
            !stored ||
            stored.releasedAt !== null ||
            stored.ownerTabId !== validExpected.ownerTabId ||
            stored.fencingToken !== validExpected.fencingToken
          ) {
            return { renewed: false, currentOwner: stored };
          }

          const renewed: CookingSessionOwnershipRecord = {
            ...stored,
            heartbeatAt: now,
            leaseExpiresAt: addMsIso(now, leaseDurationMs),
          };
          await database.databaseMetadata.put({
            key: ownerKey,
            value: renewed,
            updatedAt: now,
          });
          return { renewed: true, ownership: renewed };
        });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /** Releases ownership cleanly only if `(ownerTabId, fencingToken)` still matches. */
    async releaseSessionOwnership(params: {
      sessionId: string;
      ownerTabId: string;
      fencingToken: number;
      now?: IsoTimestamp;
    }): Promise<boolean> {
      const validSessionId = validateOrThrow(
        nonEmptyIdSchema,
        params.sessionId,
        'cookingSessions.sessionId',
      );
      const validExpected = validateOrThrow(
        expectedSessionOwnerSchema,
        { ownerTabId: params.ownerTabId, fencingToken: params.fencingToken },
        'cookingSessions.expectedOwner',
      );
      const now = params.now ?? nowIsoTimestamp();
      const ownerKey = getSessionOwnershipMetadataKey(validSessionId);

      try {
        return await database.transaction('rw', database.databaseMetadata, async () => {
          const meta = await database.databaseMetadata.get(ownerKey);
          const stored = meta ? parseOwnershipMetadata(meta.value) : null;
          if (
            !stored ||
            stored.releasedAt !== null ||
            stored.ownerTabId !== validExpected.ownerTabId ||
            stored.fencingToken !== validExpected.fencingToken
          ) {
            return false;
          }
          const released: CookingSessionOwnershipRecord = {
            ...stored,
            releasedAt: now,
          };
          await database.databaseMetadata.put({
            key: ownerKey,
            value: released,
            updatedAt: now,
          });
          return true;
        });
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Starts a new Cooking Studio session with an immutable recipe snapshot (D14).
     * Enforces acyclic task DAG validation and at most one Active session per recipe atomically (Blueprint §12.1).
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
      validateSnapshotStepsOrThrow(validSnapshot);

      const defaultTaskStates: Record<string, TaskStateRecord> = {};
      if (input.taskStates) {
        Object.assign(
          defaultTaskStates,
          validateOrThrow(taskStatesMapSchema, input.taskStates, 'cookingSessions.taskStates'),
        );
      } else {
        for (const step of validSnapshot.steps) {
          defaultTaskStates[step.stepId] = {
            taskId: step.stepId,
            status: 'Ready',
            completedAt: null,
            skippedAt: null,
            startedAt: null,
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
              : (validSnapshot.steps[0]?.stepId ?? null),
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
     * S7-D5 atomic operation: pauses any existing Active session for `recipeId`
     * (freezing any Running timers and releasing its D12 ownership record) and creates
     * a brand-new Active session in one atomic Dexie `rw` transaction.
     */
    async pauseActiveAndStartSession(
      input: StartCookingSessionInput,
      options?: { now?: IsoTimestamp },
    ): Promise<{
      pausedSessions: CookingSessionRecord[];
      createdSession: CookingSessionRecord;
    }> {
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
      validateSnapshotStepsOrThrow(validSnapshot);

      const defaultTaskStates: Record<string, TaskStateRecord> = {};
      if (input.taskStates) {
        Object.assign(
          defaultTaskStates,
          validateOrThrow(taskStatesMapSchema, input.taskStates, 'cookingSessions.taskStates'),
        );
      } else {
        for (const step of validSnapshot.steps) {
          defaultTaskStates[step.stepId] = {
            taskId: step.stepId,
            status: 'Ready',
            completedAt: null,
            skippedAt: null,
            startedAt: null,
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
              : (validSnapshot.steps[0]?.stepId ?? null),
          recipeSnapshot: validSnapshot,
          sessionDataVersion: 1,
          deletedAt: null,
          revision: 1,
        },
        'cookingSessions.create',
      );

      try {
        const result = await database.transaction(
          'rw',
          [database.databaseMetadata, database.cookingSessions],
          async () => {
            const existing = await database.cookingSessions
              .where('recipeId')
              .equals(validRecipeId)
              .toArray();

            const pausedSessions: CookingSessionRecord[] = [];
            for (const row of existing) {
              if (row.status === 'Active' && row.deletedAt === null) {
                const pausedRow = validateOrThrow(
                  cookingSessionRecordSchema,
                  {
                    ...row,
                    status: 'Paused',
                    pausedAt: now,
                    timerStates: pauseRunningTimersMap(row.timerStates, now),
                    lastUpdatedAt: now,
                    revision: nextRevision(row.revision),
                  },
                  'cookingSessions.pauseExisting',
                );
                await database.cookingSessions.put(pausedRow);
                pausedSessions.push(pausedRow);

                const ownerKey = getSessionOwnershipMetadataKey(row.sessionId);
                const ownerMeta = await database.databaseMetadata.get(ownerKey);
                const parsedOwner = ownerMeta ? parseOwnershipMetadata(ownerMeta.value) : null;
                if (parsedOwner && parsedOwner.releasedAt === null) {
                  await database.databaseMetadata.put({
                    key: ownerKey,
                    value: { ...parsedOwner, releasedAt: now },
                    updatedAt: now,
                  });
                }
              }
            }

            await database.cookingSessions.add(candidate);
            return { pausedSessions, createdSession: candidate };
          },
        );

        for (const paused of result.pausedSessions) {
          notifier.notify({
            table: 'cookingSessions',
            recordId: paused.sessionId,
            operation: 'update',
            revision: paused.revision,
          });
        }
        notifier.notify({
          table: 'cookingSessions',
          recordId: result.createdSession.sessionId,
          operation: 'create',
          revision: result.createdSession.revision,
        });
        return result;
      } catch (error) {
        throw normalizeDatabaseError(error);
      }
    },

    /**
     * Atomically autosaves session progress, task states, and timer states (Blueprint §13.1).
     * Enforces D12 ownership/fencing verification (when `expectedOwner` is supplied),
     * D05 optimistic revision check, and D14 recipeSnapshot immutability inside one transaction.
     */
    async autosaveSession(
      sessionId: string,
      expectedRevision: number,
      input: AutosaveCookingSessionInput,
      options?: { now?: IsoTimestamp; expectedOwner?: ExpectedSessionOwner },
    ): Promise<CookingSessionRecord> {
      const validId = validateOrThrow(nonEmptyIdSchema, sessionId, 'cookingSessions.sessionId');
      const validExpectedRev = validateOrThrow(
        revisionSchema,
        expectedRevision,
        'cookingSessions.expectedRevision',
      );
      const now = options?.now ?? nowIsoTimestamp();

      try {
        const updated = await database.transaction(
          'rw',
          [database.databaseMetadata, database.cookingSessions],
          async () => {
            if (options?.expectedOwner) {
              await assertSessionOwnershipInTransaction(database, validId, options.expectedOwner);
            }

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
                activeDurationSeconds:
                  input.activeDurationSeconds ?? existing.activeDurationSeconds,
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
          },
        );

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
     * verifies D12 ownership/fencing (when supplied) + D05 revision, marks session Completed,
     * creates exactly one cookingHistory record, links active sessionNotes to historyId,
     * and releases the session ownership record. Any failure rolls back all changes completely.
     */
    async completeSession(
      sessionId: string,
      expectedRevision: number,
      input: CompleteCookingSessionInput,
      options?: { now?: IsoTimestamp; expectedOwner?: ExpectedSessionOwner },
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
          [
            database.databaseMetadata,
            database.cookingSessions,
            database.cookingHistory,
            database.sessionNotes,
          ],
          async () => {
            if (options?.expectedOwner) {
              await assertSessionOwnershipInTransaction(database, validId, options.expectedOwner);
            }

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
                recipeNameSnapshot: existing.recipeSnapshot.name,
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

            // Release ownership cleanly in the same atomic transaction upon completion.
            const ownerKey = getSessionOwnershipMetadataKey(validId);
            const ownerMeta = await database.databaseMetadata.get(ownerKey);
            const parsedOwner = ownerMeta ? parseOwnershipMetadata(ownerMeta.value) : null;
            if (parsedOwner && parsedOwner.releasedAt === null) {
              await database.databaseMetadata.put({
                key: ownerKey,
                value: { ...parsedOwner, releasedAt: now },
                updatedAt: now,
              });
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
     * UX-D1 atomic final-task Undo recovery:
     * Reopens a just-completed session back to Active, reverts taskStates/currentTaskId,
     * removes the just-created cookingHistory entry so a subsequent completion still produces
     * exactly one history record, unlinks active sessionNotes (preserving every note intact),
     * and acquires fresh D12 ownership — all in one atomic 4-table Dexie `rw` transaction.
     */
    async reopenCompletedSessionForFinalTaskUndo(params: {
      sessionId: string;
      historyId: string;
      expectedSessionRevision: number;
      taskStates: Record<string, TaskStateRecord>;
      currentTaskId: string | null;
      ownerTabId: string;
      lockMode?: SessionLockMode;
      leaseDurationMs?: number;
      now?: IsoTimestamp;
    }): Promise<{
      session: CookingSessionRecord;
      ownership: CookingSessionOwnershipRecord;
      unlinkedNoteCount: number;
    }> {
      const validSessionId = validateOrThrow(
        nonEmptyIdSchema,
        params.sessionId,
        'cookingSessions.sessionId',
      );
      const validHistoryId = validateOrThrow(
        nonEmptyIdSchema,
        params.historyId,
        'cookingHistory.historyId',
      );
      const validOwnerTabId = validateOrThrow(
        nonEmptyIdSchema,
        params.ownerTabId,
        'cookingSessions.ownerTabId',
      );
      const validTaskStates = validateOrThrow(
        taskStatesMapSchema,
        params.taskStates,
        'cookingSessions.taskStates',
      );
      const leaseDurationMs = params.leaseDurationMs ?? DEFAULT_SESSION_LEASE_MS;
      const now = params.now ?? nowIsoTimestamp();

      try {
        const result = await database.transaction(
          'rw',
          [
            database.databaseMetadata,
            database.cookingSessions,
            database.cookingHistory,
            database.sessionNotes,
          ],
          async () => {
            const existing = await database.cookingSessions.get(validSessionId);
            if (!existing || existing.deletedAt !== null) {
              throw new RecordNotFoundError('cookingSessions', validSessionId);
            }
            assertExpectedRevision(
              'cookingSessions',
              validSessionId,
              params.expectedSessionRevision,
              existing.revision,
            );
            if (existing.status !== 'Completed') {
              throw new ConstraintViolationError(
                'cookingSessions',
                'session_not_completed',
                `Cooking session ${validSessionId} is not Completed and cannot be reopened via final-task Undo.`,
              );
            }

            // Ensure no other Active session already exists for the same recipe.
            const sameRecipeSessions = await database.cookingSessions
              .where('recipeId')
              .equals(existing.recipeId)
              .toArray();
            if (
              sameRecipeSessions.some(
                (s) =>
                  s.sessionId !== validSessionId && s.status === 'Active' && s.deletedAt === null,
              )
            ) {
              throw new ConstraintViolationError(
                'cookingSessions',
                'unique_active_session_per_recipe',
                `Another active cooking session already exists for recipe ${existing.recipeId}.`,
              );
            }

            const history = await database.cookingHistory.get(validHistoryId);
            if (!history || history.deletedAt !== null || history.sessionId !== validSessionId) {
              throw new RecordNotFoundError('cookingHistory', validHistoryId);
            }

            const reopenedSession = validateOrThrow(
              cookingSessionRecordSchema,
              {
                ...existing,
                status: 'Active',
                completedAt: null,
                pausedAt: null,
                taskStates: validTaskStates,
                currentTaskId: params.currentTaskId,
                lastUpdatedAt: now,
                revision: nextRevision(existing.revision),
              },
              'cookingSessions.reopenFinalTaskUndo',
            );

            // Unlink session notes from the reverted historyId without losing any note content.
            const notes = await database.sessionNotes
              .where('sessionId')
              .equals(validSessionId)
              .toArray();
            const unlinkedNotes: Array<{ noteId: string; revision: number }> = [];
            for (const note of notes) {
              if (note.deletedAt === null && note.historyId === validHistoryId) {
                const unlinked = validateOrThrow(
                  sessionNoteRecordSchema,
                  {
                    ...note,
                    historyId: null,
                    updatedAt: now,
                    revision: nextRevision(note.revision),
                  },
                  'sessionNotes.unlinkHistoryOnUndo',
                );
                await database.sessionNotes.put(unlinked);
                unlinkedNotes.push({ noteId: unlinked.noteId, revision: unlinked.revision });
              }
            }

            await database.cookingHistory.delete(validHistoryId);
            await database.cookingSessions.put(reopenedSession);

            // Acquire fresh monotonic D12 ownership atomically.
            const ownerKey = getSessionOwnershipMetadataKey(validSessionId);
            const ownerMeta = await database.databaseMetadata.get(ownerKey);
            const prevOwner = ownerMeta ? parseOwnershipMetadata(ownerMeta.value) : null;
            const nextToken = (prevOwner?.fencingToken ?? 0) + 1;
            const ownership: CookingSessionOwnershipRecord = {
              sessionId: validSessionId,
              ownerTabId: validOwnerTabId,
              fencingToken: nextToken,
              acquiredAt: now,
              heartbeatAt: now,
              leaseExpiresAt: addMsIso(now, leaseDurationMs),
              lockMode: params.lockMode ?? 'indexeddb_only',
              releasedAt: null,
            };
            await database.databaseMetadata.put({
              key: ownerKey,
              value: ownership,
              updatedAt: now,
            });

            return {
              session: reopenedSession,
              ownership,
              unlinkedNotes,
            };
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
          recordId: validHistoryId,
          operation: 'soft_delete',
          revision: 1,
        });
        for (const note of result.unlinkedNotes) {
          notifier.notify({
            table: 'sessionNotes',
            recordId: note.noteId,
            operation: 'update',
            revision: note.revision,
          });
        }

        return {
          session: result.session,
          ownership: result.ownership,
          unlinkedNoteCount: result.unlinkedNotes.length,
        };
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
