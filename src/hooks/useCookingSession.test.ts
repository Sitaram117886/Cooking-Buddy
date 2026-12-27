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
import { SessionLockManager, TimerAudioService, type TimerClock } from '@/services/cooking';
import {
  buildLegacyV1Snapshot,
  buildSyntheticFullRecipe,
} from '../../tests/fixtures/cookingStudioFixtures';
import { useCookingSession } from './useCookingSession';

describe('useCookingSession (V1 instruction-driven workflow, manual timers, confirmation gate, recovery)', () => {
  let db: CookingBuddyDatabase;
  let sessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let historyRepo: ReturnType<typeof createCookingHistoryRepository>;
  let notesRepo: ReturnType<typeof createSessionNotesRepository>;
  let settingsRepo: ReturnType<typeof createSettingsRepository>;
  let monoMs: number;
  let wallMs: number;
  let clock: TimerClock;

  function makeLockManager() {
    return new SessionLockManager({
      persistence: sessionsRepo,
      webLocks: null,
      storage: null,
      channelFactory: () => null,
      now: clock.wallNowIso,
      heartbeatIntervalMs: 60_000,
    });
  }

  beforeEach(async () => {
    monoMs = 1_000;
    wallMs = Date.parse('2026-12-13T10:00:00.000Z');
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

  it('recovers crashed legacy parallel-task Active session via non-destructive normalization and D13 Paused timer recovery', async () => {
    const legacySnapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      {
        recipeId: 'cb-in-99001',
        servings: 4,
        recipeSnapshot: legacySnapshot,
        taskStates: {
          'task-prep-base': {
            taskId: 'task-prep-base',
            status: 'Completed',
            completedAt: '2026-12-12T05:55:00.000Z',
            skippedAt: null,
          },
          'task-simmer-gravy': {
            taskId: 'task-simmer-gravy',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
          },
          'task-toast-spices': {
            taskId: 'task-toast-spices',
            status: 'Ready',
            completedAt: null,
            skippedAt: null,
          },
          'task-combine-finish': {
            taskId: 'task-combine-finish',
            status: 'Waiting',
            completedAt: null,
            skippedAt: null,
          },
        },
        timerStates: {
          'tmr-crash': {
            timerId: 'tmr-crash',
            taskId: 'task-simmer-gravy',
            totalDurationSeconds: 180,
            remainingSeconds: 145,
            status: 'Running',
            lastSavedAt: '2026-12-12T06:00:00.000Z',
            snoozeCount: 0,
          },
        },
        currentTaskId: 'task-simmer-gravy',
      },
      { now: '2026-12-12T06:00:00.000Z' },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession('cb-in-99001', params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    expect(result.current.isOwner).toBe(true);
    // Legacy task-simmer-gravy normalized to step-2; step-1 preserved as Completed!
    expect(result.current.currentStepId).toBe('step-2');
    expect(result.current.progress.completedCount).toBe(1);
    expect(result.current.progress.completedPercent).toBe(25);
    // Timer preserved, remapped to step-2, recovered Paused at exact 145s (D13)
    expect(result.current.timerEngineState.timers['tmr-crash']?.taskId).toBe('step-2');
    expect(result.current.timerEngineState.timers['tmr-crash']?.status).toBe('Paused');
    expect(result.current.timerEngineState.timers['tmr-crash']?.remainingSeconds).toBe(145);
    unmount();
  });

  it('enforces instruction completion, skip, undo, non-mutating navigation, independent timers, Not Yet, and exactly-once Finish Cooking', async () => {
    const recipe = buildSyntheticFullRecipe();
    const params = new URLSearchParams('servings=4');
    let cookbookNotifiedCount = 0;
    const unsubCookbook = subscribeSameTabCookbookChange(() => {
      cookbookNotifiedCount += 1;
    });

    const { result, unmount } = renderHook(() =>
      useCookingSession(recipe.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        prepDurationSeconds: 0,
        loadRecipe: async () => recipe,
        loadDiscovery: (async () => ({
          manifest: {
            catalogueVersion: '1.1.0',
            schemaVersion: '1.0.0',
          },
          dictionary: {
            schemaVersion: '1.0.0',
            assumesStaplesAvailable: false,
            categories: [],
            ingredients: [],
          },
          allergens: {
            schemaVersion: '1.0.0',
            safetyDisclaimer: 'Disclaimer',
            allergens: [],
          },
        })) as unknown as Parameters<typeof useCookingSession>[2] extends {
          loadDiscovery?: infer T;
        }
          ? T
          : never,
        loadAllergensMap: async () => ({
          schemaVersion: '1.0.0',
          safetyDisclaimer: 'Disclaimer',
          runtimeInterpretationRules: {
            verified: '',
            needs_review: '',
            unverified: '',
            missing: '',
          },
          unresolvedAllergenPolicyNotes: [],
          mappings: [],
        }),
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    expect(result.current.currentStepId).toBe('step-1');
    expect(result.current.progress.totalSteps).toBe(4);
    expect(result.current.progress.completedCount).toBe(0);

    // Create a manual timer on step-1 -> navigate to step-2 -> timer keeps running independently!
    act(() => {
      result.current.createAndStartStepTimer('step-1', 300, 'Chop & sweat onions');
    });
    const timerId = Object.keys(result.current.timerEngineState.timers)[0]!;
    expect(result.current.timerEngineState.timers[timerId]?.status).toBe('Running');
    expect(result.current.timerEngineState.timers[timerId]?.label).toBe('Chop & sweat onions');

    // Pure navigation NEVER marks steps completed/skipped or stops timers
    act(() => {
      result.current.goToNextStep();
    });
    expect(result.current.currentStepId).toBe('step-2');
    expect(result.current.progress.completedCount).toBe(0);
    expect(result.current.timerEngineState.timers[timerId]?.status).toBe('Running');

    // Finish step-1 MUST NOT silently cancel step-1's running timer!
    act(() => {
      result.current.finishStepById('step-1');
    });
    expect(result.current.progress.completedCount).toBe(1);
    expect(result.current.progress.completedPercent).toBe(25);
    expect(result.current.timerEngineState.timers[timerId]?.status).toBe('Running');
    expect(result.current.finishConfirmationOpen).toBe(false);

    // Undo completion immediately decreases progress while preserving timer
    act(() => {
      result.current.undoStepById('step-1');
    });
    expect(result.current.progress.completedCount).toBe(0);
    expect(result.current.progress.completedPercent).toBe(0);
    expect(result.current.timerEngineState.timers[timerId]?.status).toBe('Running');

    // Re-finish step-1, skip step-2, finish step-3, skip step-4 -> all terminal & >=1 completed -> opens confirmation (NOT auto-completed!)
    act(() => {
      result.current.finishStepById('step-1');
      result.current.skipStepById('step-2');
      result.current.finishStepById('step-3');
      result.current.skipStepById('step-4');
    });
    expect(result.current.phase).toBe('ready');
    expect(result.current.progress.completedCount).toBe(2);
    expect(result.current.progress.skippedCount).toBe(2);
    expect(result.current.progress.completedPercent).toBe(50);
    expect(result.current.progress.canFinishCooking).toBe(true);
    expect(result.current.finishConfirmationOpen).toBe(true);
    expect(await db.cookingHistory.count()).toBe(0);

    // Not Yet returns to active session; Undo skip reverts step-4 cleanly
    act(() => {
      result.current.dismissFinishConfirmation();
    });
    expect(result.current.finishConfirmationOpen).toBe(false);
    expect(result.current.phase).toBe('ready');

    act(() => {
      result.current.undoStepById('step-4');
    });
    expect(result.current.progress.skippedCount).toBe(1);
    expect(result.current.progress.canFinishCooking).toBe(false);

    // Finish step-4 -> opens confirmation again -> confirm Finish Cooking twice concurrently -> exactly ONE history row!
    act(() => {
      result.current.finishStepById('step-4');
    });
    expect(result.current.finishConfirmationOpen).toBe(true);

    let results: boolean[] = [];
    await act(async () => {
      results = await Promise.all([
        result.current.completeCookingSession({ personalRating: null }),
        result.current.completeCookingSession({ personalRating: null }),
      ]);
    });
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(result.current.phase).toBe('completed');
    expect(result.current.completedResult?.history.historyId).toBeTruthy();
    expect(await db.cookingHistory.count()).toBe(1);
    expect(cookbookNotifiedCount).toBe(1);

    // Post-completion enrichment updates the existing history row without creating duplicates
    await act(async () => {
      await result.current.enrichCompletedHistory({
        personalRating: 5,
        noteContent: 'Great flavour balance.',
      });
    });
    expect(await db.cookingHistory.count()).toBe(1);
    expect(result.current.completedResult?.history.personalRating).toBe(5);
    expect(result.current.sessionNotes).toHaveLength(1);

    unsubCookbook();
    unmount();
  });

  it('keeps session active and never triggers finalization when ALL instructions are skipped', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      { recipeId: snapshot.recipeId, servings: 4, recipeSnapshot: snapshot },
      { now: clock.wallNowIso() },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    act(() => {
      result.current.skipStepById('step-1');
      result.current.skipStepById('step-2');
      result.current.skipStepById('step-3');
      result.current.skipStepById('step-4');
    });

    expect(result.current.progress.allSkipped).toBe(true);
    expect(result.current.progress.canFinishCooking).toBe(false);
    expect(result.current.finishConfirmationOpen).toBe(false);
    expect(result.current.phase).toBe('ready');

    // Explicit completeCookingSession call must ALSO refuse to finalize an all-skipped session
    let completed = true;
    await act(async () => {
      completed = await result.current.completeCookingSession();
    });
    expect(completed).toBe(false);
    expect(result.current.phase).toBe('ready');
    expect(await db.cookingHistory.count()).toBe(0);
    unmount();
  });

  it('timer expiry never completes an instruction or opens Finish Cooking confirmation', async () => {
    const snapshot = buildLegacyV1Snapshot({
      steps: [
        {
          stepId: 'step-1',
          order: 1,
          text: 'Simmer tea for 10 seconds.',
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ],
      tasks: [
        {
          taskId: 'step-1',
          stepId: 'step-1',
          stepIds: ['step-1'],
          order: 1,
          dependsOn: [],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ],
    });
    const seeded = await sessionsRepo.startSession(
      { recipeId: snapshot.recipeId, servings: 2, recipeSnapshot: snapshot },
      { now: clock.wallNowIso() },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        tickIntervalMs: 20,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    act(() => {
      result.current.createAndStartStepTimer('step-1', 10, 'Steep tea');
    });
    const timerId = Object.keys(result.current.timerEngineState.timers)[0]!;

    // Advance clock past expiry
    monoMs += 11_000;
    wallMs += 11_000;

    await waitFor(() => {
      expect(result.current.timerEngineState.timers[timerId]?.status).toBe('Expired');
    });

    // Step stays Pending, session stays Active, confirmation stays CLOSED!
    expect(result.current.session?.taskStates['step-1']?.status).toBe('Ready');
    expect(result.current.finishConfirmationOpen).toBe(false);
    expect(result.current.phase).toBe('ready');
    expect(await db.cookingHistory.count()).toBe(0);
    unmount();
  });

  it('retains latest edits on IndexedDB autosave failure, recovers on retrySave, and supports Exit Without Saving soft-delete', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      { recipeId: snapshot.recipeId, servings: 4, recipeSnapshot: snapshot },
      { now: clock.wallNowIso() },
    );

    const autosaveSpy = vi.spyOn(sessionsRepo, 'autosaveSession');
    autosaveSpy.mockRejectedValueOnce(new StorageQuotaError());

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    act(() => {
      result.current.adjustServings(8);
    });

    await waitFor(() => {
      expect(result.current.saveState).toBe('error');
    });
    expect(result.current.session?.servings).toBe(8);

    await act(async () => {
      await result.current.retrySave();
    });
    expect(result.current.saveState).toBe('saved');
    const persisted = await sessionsRepo.getById(seeded.sessionId);
    expect(persisted?.servings).toBe(8);

    // Exit Without Saving soft-deletes session + notes with zero history row (30-day recovery)
    await act(async () => {
      await result.current.addSessionNote('Temporary note');
    });
    await act(async () => {
      await result.current.exitWithoutSaving();
    });
    expect(await sessionsRepo.getById(seeded.sessionId)).toBeUndefined();
    expect(await db.cookingHistory.count()).toBe(0);
    expect(await db.recentlyDeleted.count()).toBeGreaterThanOrEqual(2);
    unmount();
  });

  it('cancels ONLY the completed step running timer on confirmed finish, preserves concurrent timers for other steps, persists to IndexedDB, and supports explicit completion with unfinished steps', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      { recipeId: snapshot.recipeId, servings: 4, recipeSnapshot: snapshot },
      { now: clock.wallNowIso() },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    // Start concurrent timers on step-1, step-2, and step-3
    act(() => {
      result.current.createAndStartStepTimer('step-1', 180, 'Saute onions');
      result.current.createAndStartStepTimer('step-2', 240, 'Simmer gravy');
      result.current.createAndStartStepTimer('step-3', 300, 'Toast spices');
    });

    const timersByStep = Object.values(result.current.timerEngineState.timers);
    const step1Timer = timersByStep.find((t) => t.taskId === 'step-1')!;
    const step2Timer = timersByStep.find((t) => t.taskId === 'step-2')!;
    const step3Timer = timersByStep.find((t) => t.taskId === 'step-3')!;

    // Confirming Finish Step on step-2 with cancelStepRunningTimers removes ONLY step-2's timer
    act(() => {
      result.current.finishStepById('step-2', { cancelStepRunningTimers: true });
    });

    expect(result.current.session?.taskStates['step-2']?.status).toBe('Completed');
    expect(result.current.timerEngineState.timers[step2Timer.timerId]).toBeUndefined();
    expect(result.current.timerEngineState.timers[step1Timer.timerId]?.status).toBe('Running');
    expect(result.current.timerEngineState.timers[step3Timer.timerId]?.status).toBe('Running');

    // Wait for IndexedDB autosave and verify persisted state matches (step-2 completed, timer removed, others intact)
    await waitFor(async () => {
      const persisted = await sessionsRepo.getById(seeded.sessionId);
      expect(persisted?.taskStates['step-2']?.status).toBe('Completed');
      expect(persisted?.timerStates[step2Timer.timerId]).toBeUndefined();
      expect(persisted?.timerStates[step1Timer.timerId]?.status).toBe('Running');
      expect(persisted?.timerStates[step3Timer.timerId]?.status).toBe('Running');
    });

    // Standard completeCookingSession WITHOUT allowIncompleteSteps refuses while steps 1, 3, 4 are incomplete
    let blockedResult = true;
    await act(async () => {
      blockedResult = await result.current.completeCookingSession();
    });
    expect(blockedResult).toBe(false);
    expect(result.current.phase).toBe('ready');

    // Explicit "Finish cooking anyway" from final step-4 completes step-4, resolves all timers,
    // and persists exactly one history row even under duplicate concurrent calls
    let concurrentResults: boolean[] = [];
    await act(async () => {
      concurrentResults = await Promise.all([
        result.current.completeCookingSession({
          allowIncompleteSteps: true,
          completeStepId: 'step-4',
        }),
        result.current.completeCookingSession({
          allowIncompleteSteps: true,
          completeStepId: 'step-4',
        }),
      ]);
    });

    expect(concurrentResults.filter(Boolean)).toHaveLength(1);
    expect(result.current.phase).toBe('completed');
    expect(await db.cookingHistory.count()).toBe(1);

    const completedPersisted = await sessionsRepo.getById(seeded.sessionId);
    expect(completedPersisted?.status).toBe('Completed');
    expect(completedPersisted?.taskStates['step-2']?.status).toBe('Completed');
    expect(completedPersisted?.taskStates['step-4']?.status).toBe('Completed');
    expect(completedPersisted?.taskStates['step-1']?.status).toBe('Ready');
    expect(completedPersisted?.taskStates['step-3']?.status).toBe('Ready');
    expect(completedPersisted?.timerStates[step1Timer.timerId]?.status).toBe('Dismissed');
    expect(completedPersisted?.timerStates[step3Timer.timerId]?.status).toBe('Dismissed');
    unmount();
  });

  it('refuses allowIncompleteSteps completion if zero instructions would be completed', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const seeded = await sessionsRepo.startSession(
      { recipeId: snapshot.recipeId, servings: 4, recipeSnapshot: snapshot },
      { now: clock.wallNowIso() },
    );

    const params = new URLSearchParams(`sessionId=${seeded.sessionId}`);
    const { result, unmount } = renderHook(() =>
      useCookingSession(snapshot.recipeId, params, {
        sessionsRepo,
        historyRepo,
        notesRepo,
        settingsRepo,
        clock,
        createLockManager: makeLockManager,
        createAudioService: () => new TimerAudioService(() => null),
      }),
    );

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
    });

    let completed = true;
    await act(async () => {
      completed = await result.current.completeCookingSession({ allowIncompleteSteps: true });
    });
    expect(completed).toBe(false);
    expect(result.current.phase).toBe('ready');
    expect(await db.cookingHistory.count()).toBe(0);
    unmount();
  });
});
