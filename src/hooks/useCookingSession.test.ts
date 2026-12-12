import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCookingHistoryRepository,
  createCookingSessionsRepository,
  createDatabase,
  createSessionNotesRepository,
  createSettingsRepository,
  CrossTabChangeNotifier,
  StorageQuotaError,
  type CookingBuddyDatabase,
} from '@/database';
import { subscribeSameTabCookbookChange } from '@/features/cookbook/hooks/sameTabSync';
import {
  buildInitialTaskStates,
  SessionLockManager,
  TimerAudioService,
  type TimerClock,
} from '@/services/cooking';
import {
  buildLegacyV1Snapshot,
  buildSyntheticFullRecipe,
} from '../../tests/fixtures/cookingStudioFixtures';
import { useCookingSession } from './useCookingSession';

describe('useCookingSession (reliability, crash recovery, failure retention, completion atomicity)', () => {
  let db: CookingBuddyDatabase;
  let sessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let historyRepo: ReturnType<typeof createCookingHistoryRepository>;
  let notesRepo: ReturnType<typeof createSessionNotesRepository>;
  let settingsRepo: ReturnType<typeof createSettingsRepository>;
  let monoMs: number;
  let wallMs: number;
  let clock: TimerClock;

  beforeEach(async () => {
    monoMs = 1_000;
    wallMs = Date.parse('2026-12-12T10:00:00.000Z');
    clock = {
      monotonicNowMs: () => monoMs,
      wallNowIso: () => new Date(wallMs).toISOString(),
    };
    db = createDatabase(`cb_hook_test_${Math.random().toString(36).slice(2)}`);
    await db.open();
    const notifier = new CrossTabChangeNotifier();
    sessionsRepo = createCookingSessionsRepository(db, notifier);
    historyRepo = createCookingHistoryRepository(db, notifier);
    notesRepo = createSessionNotesRepository(db, notifier);
    settingsRepo = createSettingsRepository(db, notifier);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('recovers crashed Active session with Running timers restored to Paused at persisted remainingSeconds (D13)', async () => {
    // Seed an Active session with a Running timer whose lastSavedAt was hours ago (simulating crash)
    const seeded = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
        timerStates: {
          'tmr-crash': {
            timerId: 'tmr-crash',
            taskId: 'task-prep-base',
            totalDurationSeconds: 180,
            remainingSeconds: 145,
            status: 'Running',
            lastSavedAt: '2026-12-12T06:00:00.000Z',
            snoozeCount: 0,
          },
        },
      },
      { now: '2026-12-12T06:00:00.000Z' },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: () =>
          new SessionLockManager({
            persistence: sessionsRepo,
            webLocks: null,
            storage: null,
            channelFactory: () => null,
            now: clock.wallNowIso,
            heartbeatIntervalMs: 60_000,
          }),
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    expect(result.current.isOwner).toBe(true);
    expect(result.current.timerEngineState.timers['tmr-crash']?.status).toBe('Paused');
    expect(result.current.timerEngineState.timers['tmr-crash']?.remainingSeconds).toBe(145);
    unmount();
  });

  it('retains latest in-memory edits on IndexedDB autosave failure and persists cleanly on retry, then completes with exactly one history row', async () => {
    const seeded = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: clock.wallNowIso() },
    );

    const autosaveSpy = vi.spyOn(sessionsRepo, 'autosaveSession');
    autosaveSpy.mockRejectedValueOnce(new StorageQuotaError());

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: () =>
          new SessionLockManager({
            persistence: sessionsRepo,
            webLocks: null,
            storage: null,
            channelFactory: () => null,
            now: clock.wallNowIso,
            heartbeatIntervalMs: 60_000,
          }),
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    // Complete first task while IndexedDB write fails
    act(() => {
      result.current.completeTaskById('task-prep-base');
    });

    await waitFor(() => {
      expect(result.current.saveState).toBe('error');
    });
    // Latest in-memory state MUST be preserved despite DB failure
    expect(result.current.session?.taskStates['task-prep-base']?.status).toBe('Completed');
    expect(result.current.session?.taskStates['task-simmer-gravy']?.status).toBe('Ready');

    // Manual retry succeeds and persists cleanly
    await act(async () => {
      await result.current.retrySave();
    });
    await waitFor(() => {
      expect(result.current.saveState).toBe('saved');
    });
    const persisted = await sessionsRepo.getById(seeded.sessionId);
    expect(persisted?.taskStates['task-prep-base']?.status).toBe('Completed');

    // Concurrent double-submit completion produces EXACTLY ONE cookingHistory record
    let ok1 = false;
    let ok2 = false;
    await act(async () => {
      const [r1, r2] = await Promise.all([
        result.current.completeCookingSession({
          personalRating: 5,
          finalNote: 'Great spice balance',
        }),
        result.current.completeCookingSession({ personalRating: 5, finalNote: 'Duplicate click' }),
      ]);
      ok1 = r1;
      ok2 = r2;
    });
    expect(ok1 || ok2).toBe(true);
    expect(ok1 && ok2).toBe(false);
    expect(result.current.phase).toBe('completed');

    const historyRows = await db.cookingHistory
      .where('sessionId')
      .equals(seeded.sessionId)
      .toArray();
    expect(historyRows).toHaveLength(1);
    expect(historyRows[0]?.personalRating).toBe(5);

    const linkedNotes = await notesRepo.listByHistoryId(historyRows[0]!.historyId);
    expect(linkedNotes).toHaveLength(1);
    expect(linkedNotes[0]?.content).toBe('Great spice balance');

    // Stage 8 boundary: recipe-wide personalRatings & personalNotes remain completely untouched
    expect(await db.personalRatings.count()).toBe(0);
    expect(await db.personalNotes.count()).toBe(0);

    unmount();
  });

  it('surfaces active_conflict prompt when an Active session exists on fresh entry and allows atomic Pause Existing & Start New', async () => {
    const existing = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 2,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: clock.wallNowIso() },
    );

    const synthetic = buildSyntheticFullRecipe();
    const params = new URLSearchParams('servings=6');
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        notesRepo,
        settingsRepo,
        clock,
        loadRecipe: async () => synthetic,
        loadDiscovery: async () =>
          ({
            manifest: { catalogueVersion: '1.0.0' },
            dictionary: { ingredients: [], categories: [] },
            allergens: { allergens: [], safetyDisclaimer: '' },
          }) as never,
        loadAllergensMap: async () => ({ mappings: [] }) as never,
        createLockManager: () =>
          new SessionLockManager({
            persistence: sessionsRepo,
            webLocks: null,
            storage: null,
            channelFactory: () => null,
            now: clock.wallNowIso,
            heartbeatIntervalMs: 60_000,
          }),
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('active_conflict');
    });
    expect(result.current.existingActiveSession?.sessionId).toBe(existing.sessionId);

    await act(async () => {
      await result.current.pauseExistingAndStartNewSession();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('preparing');
    });
    expect(result.current.prepCountdownSeconds).toBe(10);

    await act(async () => {
      await result.current.skipPreparation();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });
    expect(result.current.session?.sessionId).not.toBe(existing.sessionId);
    expect(result.current.session?.servings).toBe(6);

    const priorAfterSwitch = await sessionsRepo.getById(existing.sessionId);
    expect(priorAfterSwitch?.status).toBe('Paused');
    unmount();
  });

  it('UX-D3: preparation screen creates zero orphan DB sessions if user leaves before starting', async () => {
    const synthetic = buildSyntheticFullRecipe();
    const params = new URLSearchParams('servings=4');
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        loadRecipe: async () => synthetic,
        loadDiscovery: async () =>
          ({
            manifest: { catalogueVersion: '1.1.0' },
            dictionary: { ingredients: [], categories: [] },
            allergens: { allergens: [], safetyDisclaimer: '' },
          }) as never,
        loadAllergensMap: async () => ({ mappings: [] }) as never,
        createLockManager: () =>
          new SessionLockManager({
            persistence: sessionsRepo,
            webLocks: null,
            storage: null,
            channelFactory: () => null,
            now: clock.wallNowIso,
            heartbeatIntervalMs: 60_000,
          }),
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('preparing');
    });
    expect(await db.cookingSessions.count()).toBe(0);
    unmount();
    expect(await db.cookingSessions.count()).toBe(0);
  });

  it('UX-D1 + Finding 1: stops linked timer on task finish, auto-completes on final task, supports post-completion enrichment and atomic final-task Undo', async () => {
    const seeded = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: buildLegacyV1Snapshot(),
      },
      { now: clock.wallNowIso() },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: () =>
          new SessionLockManager({
            persistence: sessionsRepo,
            webLocks: null,
            storage: null,
            channelFactory: () => null,
            now: clock.wallNowIso,
            heartbeatIntervalMs: 60_000,
          }),
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    // Add a session note before completion to verify preservation across Undo
    await act(async () => {
      await result.current.addSessionNote('Extra ginger worked well');
    });

    // Start a countdown timer on task-prep-base, then complete task-prep-base -> timer must stop (Finding 1)
    act(() => {
      result.current.createAndStartTaskTimer('task-prep-base', 120);
    });
    const createdTimerId = Object.keys(result.current.timerEngineState.timers)[0]!;
    expect(result.current.timerEngineState.timers[createdTimerId]?.status).toBe('Running');

    act(() => {
      result.current.completeTaskById('task-prep-base');
    });
    expect(result.current.timerEngineState.timers[createdTimerId]?.status).toBe('Dismissed');
    expect(result.current.timerEngineState.timers[createdTimerId]?.remainingSeconds).toBe(0);

    // Complete remaining tasks; the final task must trigger UX-D1 immediate automatic completion!
    act(() => {
      result.current.completeTaskById('task-simmer-gravy');
      result.current.skipTaskById('task-toast-spices');
      result.current.completeTaskById('task-combine-finish');
    });

    await waitFor(() => {
      expect(result.current.phase).toBe('completed');
    });
    expect(result.current.completedResult?.history.personalRating).toBeNull();
    expect(await db.cookingHistory.count()).toBe(1);

    // Post-completion enrichment updates the EXISTING history row (zero duplicate history rows!)
    await act(async () => {
      const ok = await result.current.enrichCompletedHistory({
        personalRating: 4,
        noteContent: 'Served with jeera rice',
      });
      expect(ok).toBe(true);
    });
    expect(await db.cookingHistory.count()).toBe(1);
    expect(result.current.completedResult?.history.personalRating).toBe(4);
    expect(await db.personalRatings.count()).toBe(0);
    expect(await db.personalNotes.count()).toBe(0);

    // Atomic final-task Undo reopens the session, removes reverted history row, and preserves all notes!
    await act(async () => {
      const reopened = await result.current.undoFinalTaskCompletion();
      expect(reopened).toBe(true);
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });
    expect(result.current.session?.status).toBe('Active');
    expect(result.current.session?.taskStates['task-combine-finish']?.status).toBe('Active');
    expect(await db.cookingHistory.count()).toBe(0);
    const preservedNotes = await notesRepo.listBySessionId(seeded.sessionId);
    expect(preservedNotes).toHaveLength(2);
    expect(preservedNotes.every((n) => n.historyId === null)).toBe(true);

    // Finishing the final task again produces cleanly ONE cookingHistory row with both notes linked
    act(() => {
      result.current.completeTaskById('task-combine-finish');
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('completed');
    });
    expect(await db.cookingHistory.count()).toBe(1);
    const finalHistoryId = result.current.completedResult!.history.historyId;
    const relinkedNotes = await notesRepo.listByHistoryId(finalHistoryId);
    expect(relinkedNotes).toHaveLength(2);

    unmount();
  });

  it('final timed-task edge case: timer expiry keeps session Active, explicit completion finishes atomically once and notifies Cookbook', async () => {
    const cookbookNotified = vi.fn();
    const unsubCookbook = subscribeSameTabCookbookChange(cookbookNotified);
    try {
      const snapshot = buildLegacyV1Snapshot();
      const baseStates = buildInitialTaskStates(snapshot.tasks);
      const seeded = await sessionsRepo.startSession(
        {
          recipeId: snapshot.recipeId,
          servings: 4,
          recipeSnapshot: snapshot,
          taskStates: {
            ...baseStates,
            'task-prep-base': {
              ...baseStates['task-prep-base']!,
              status: 'Completed',
              completedAt: clock.wallNowIso(),
              startedAt: clock.wallNowIso(),
            },
            'task-simmer-gravy': {
              ...baseStates['task-simmer-gravy']!,
              status: 'Completed',
              completedAt: clock.wallNowIso(),
              startedAt: clock.wallNowIso(),
            },
            'task-toast-spices': {
              ...baseStates['task-toast-spices']!,
              status: 'Completed',
              completedAt: clock.wallNowIso(),
              startedAt: clock.wallNowIso(),
            },
            'task-combine-finish': {
              ...baseStates['task-combine-finish']!,
              status: 'Active',
              startedAt: clock.wallNowIso(),
            },
          },
          currentTaskId: 'task-combine-finish',
        },
        { now: clock.wallNowIso() },
      );

      const { result, unmount } = renderHook(() =>
        useCookingSession(snapshot.recipeId, new URLSearchParams(`sessionId=${seeded.sessionId}`), {
          sessionsRepo,
          historyRepo,
          notesRepo,
          settingsRepo,
          clock,
          createLockManager: () => new SessionLockManager({ persistence: sessionsRepo }),
          createAudioService: () => new TimerAudioService(() => null),
          tickIntervalMs: 30,
          checkpointIntervalMs: 60_000,
          prepDurationSeconds: 0,
        }),
      );

      await waitFor(() => {
        expect(result.current.phase).toBe('ready');
      });

      act(() => {
        result.current.createAndStartTaskTimer('task-combine-finish', 5);
      });
      monoMs += 6_000;

      await waitFor(() => {
        expect(result.current.expiredTimers).toHaveLength(1);
      });

      // Timer expiry MUST NOT complete task or session!
      expect(result.current.phase).toBe('ready');
      expect(result.current.session?.status).toBe('Active');
      expect(result.current.session?.taskStates['task-combine-finish']?.status).toBe('Active');
      expect(await db.cookingHistory.count()).toBe(0);

      // Explicit completion dismisses expired timer & finishes session atomically once
      act(() => {
        result.current.completeTaskById('task-combine-finish');
      });

      await waitFor(() => {
        expect(result.current.phase).toBe('completed');
      });
      expect(result.current.expiredTimers).toHaveLength(0);
      expect(await db.cookingHistory.count()).toBe(1);
      expect(cookbookNotified).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      unsubCookbook();
    }
  });

  it('S7-UX-D2 Option A: exitWithoutSaving soft-deletes unfinished session and notes with zero history rows', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      {
        recipeId: snapshot.recipeId,
        servings: 4,
        recipeSnapshot: snapshot,
        taskStates: buildInitialTaskStates(snapshot.tasks),
        currentTaskId: 'task-prep-base',
      },
      { now: clock.wallNowIso() },
    );

    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, new URLSearchParams(`sessionId=${seeded.sessionId}`), {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: () => new SessionLockManager({ persistence: sessionsRepo }),
        createAudioService: () => new TimerAudioService(() => null),
        tickIntervalMs: 500,
        checkpointIntervalMs: 60_000,
        prepDurationSeconds: 0,
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    await act(async () => {
      await result.current.addSessionNote('Temporary note to soft-delete');
    });

    let dest = '';
    await act(async () => {
      dest = await result.current.exitWithoutSaving();
    });

    expect(dest).toBe(`/recipes/${snapshot.recipeId}?servings=4`);
    expect(await db.cookingHistory.count()).toBe(0);
    const softDeletedSession = await db.cookingSessions.get(seeded.sessionId);
    expect(softDeletedSession?.deletedAt).not.toBeNull();
    const deletedRows = await db.recentlyDeleted.toArray();
    expect(deletedRows.some((r) => r.originalTable === 'cookingSessions')).toBe(true);
    expect(deletedRows.some((r) => r.originalTable === 'sessionNotes')).toBe(true);
    unmount();
  });
});
