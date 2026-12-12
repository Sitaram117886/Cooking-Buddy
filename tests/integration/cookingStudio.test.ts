// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createCookingHistoryRepository,
  createCookingSessionsRepository,
  createDatabase,
  createSessionNotesRepository,
  CrossTabChangeNotifier,
  SessionOwnershipLostError,
  type CookingBuddyDatabase,
} from '@/database';
import {
  applyInitialTaskAutoStart,
  buildInitialTaskStates,
  buildRecipeSnapshot,
  cancelTimer,
  completeTask,
  createEmptyStopwatchEngineState,
  createEmptyTimerEngineState,
  createTaskTimer,
  dismissTimerAlert,
  evaluateSnapshotAllergies,
  getExpiredTimers,
  markTaskStarted,
  pauseAllTaskStopwatches,
  recoverStopwatchesAfterReload,
  recoverTimersAfterReload,
  SessionLockManager,
  skipTask,
  snoozeTimer,
  startTask,
  startTaskStopwatch,
  stopTimersForTask,
  tickTaskStopwatches,
  tickTimers,
  undoTask,
  validateStoredSessionSnapshot,
  type TimerClock,
} from '@/services/cooking';
import { buildLegacyV1Snapshot, buildSyntheticFullRecipe } from '../fixtures/cookingStudioFixtures';

describe('Stage 7 Cooking Studio — End-to-End Persistence & Reliability Integration', () => {
  let db: CookingBuddyDatabase;
  let sessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let historyRepo: ReturnType<typeof createCookingHistoryRepository>;
  let notesRepo: ReturnType<typeof createSessionNotesRepository>;
  let monoMs: number;
  let wallMs: number;
  let clock: TimerClock;

  beforeEach(async () => {
    monoMs = 10_000;
    wallMs = Date.parse('2026-12-12T12:00:00.000Z');
    clock = {
      monotonicNowMs: () => monoMs,
      wallNowIso: () => new Date(wallMs).toISOString(),
    };
    db = createDatabase(`cb_stage7_integ_${Math.random().toString(36).slice(2)}`);
    await db.open();
    const notifier = new CrossTabChangeNotifier();
    sessionsRepo = createCookingSessionsRepository(db, notifier);
    historyRepo = createCookingHistoryRepository(db, notifier);
    notesRepo = createSessionNotesRepository(db, notifier);
  });

  afterEach(async () => {
    await db.delete();
  });

  it('executes diamond DAG with parallel timers, Undo protection after cancelled dependent timer, simultaneous expiry, D13 recovery, and atomic completion', async () => {
    const recipe = buildSyntheticFullRecipe();
    const snapshot = buildRecipeSnapshot({
      recipe,
      catalogueVersion: '1.0.0',
      selectedServings: 6,
    });
    expect(validateStoredSessionSnapshot(snapshot).valid).toBe(true);

    // Start session & claim authoritative ownership (fencingToken = 1)
    const session = await sessionsRepo.startSession(
      {
        recipeId: recipe.recipeId,
        servings: 6,
        recipeSnapshot: snapshot,
      },
      { now: clock.wallNowIso() },
    );
    const manager = new SessionLockManager({
      tabId: 'tab-primary',
      persistence: sessionsRepo,
      webLocks: null,
      storage: null,
      channelFactory: () => null,
      now: clock.wallNowIso,
      heartbeatIntervalMs: 60_000,
    });
    const acq = await manager.acquire(session.sessionId);
    expect(acq.acquired).toBe(true);
    const owner = manager.getExpectedOwner()!;

    // 1. Complete task-prep-base -> unlocks parallel branches task-simmer-gravy & task-toast-spices
    let taskStates = buildInitialTaskStates(snapshot.tasks);
    taskStates = completeTask(snapshot.tasks, taskStates, 'task-prep-base', clock.wallNowIso());
    expect(taskStates['task-simmer-gravy']?.status).toBe('Ready');
    expect(taskStates['task-toast-spices']?.status).toBe('Ready');

    // 2. Start simultaneous timers on both parallel branches + mark startedAt
    const validIds = new Set(snapshot.tasks.map((t) => t.taskId));
    let timerState = createEmptyTimerEngineState();
    ({ state: timerState } = createTaskTimer(
      timerState,
      { taskId: 'task-simmer-gravy', durationSeconds: 120, timerId: 'tmr-gravy', autoStart: true },
      validIds,
      clock,
    ));
    ({ state: timerState } = createTaskTimer(
      timerState,
      { taskId: 'task-toast-spices', durationSeconds: 120, timerId: 'tmr-spices', autoStart: true },
      validIds,
      clock,
    ));
    taskStates = markTaskStarted(taskStates, 'task-simmer-gravy', clock.wallNowIso());
    taskStates = markTaskStarted(taskStates, 'task-toast-spices', clock.wallNowIso());

    // 3. Even if tmr-spices is cancelled, task-prep-base Undo remains BLOCKED because dependent execution started
    const cancelledCheck = cancelTimer(timerState, 'tmr-spices');
    expect(undoTask(snapshot.tasks, taskStates, cancelledCheck.timers, 'task-prep-base').ok).toBe(
      false,
    );

    // 4. Advance monotonic clock by 120s while shifting Date.now() by +3h -> BOTH timers expire simultaneously
    wallMs += 3 * 60 * 60 * 1000;
    monoMs += 120_000;
    const tick = tickTimers(timerState, clock);
    timerState = tick.state;
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-gravy', 'tmr-spices']);
    expect(getExpiredTimers(timerState.timers)).toHaveLength(2);
    // Neither task auto-completed on expiry
    expect(taskStates['task-simmer-gravy']?.status).toBe('Ready');
    expect(taskStates['task-toast-spices']?.status).toBe('Ready');

    // 5. Dismiss tmr-gravy and snooze tmr-spices independently
    timerState = dismissTimerAlert(timerState, 'tmr-gravy', clock);
    timerState = snoozeTimer(timerState, 'tmr-spices', 60, clock);
    expect(timerState.timers['tmr-gravy']?.status).toBe('Dismissed');
    expect(timerState.timers['tmr-spices']?.status).toBe('Running');
    expect(timerState.timers['tmr-spices']?.snoozeCount).toBe(1);

    // 6. Persist checkpoint, simulate hard crash & reload (D13): Running timer restores Paused at 60s
    const saved = await sessionsRepo.autosaveSession(
      session.sessionId,
      session.revision,
      {
        taskStates,
        timerStates: { ...timerState.timers },
        activeDurationSeconds: 120,
      },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );
    const reloaded = await sessionsRepo.getById(session.sessionId);
    const recoveredTimers = recoverTimersAfterReload(reloaded!.timerStates);
    expect(recoveredTimers.timers['tmr-spices']?.status).toBe('Paused');
    expect(recoveredTimers.timers['tmr-spices']?.remainingSeconds).toBe(60);

    // 7. Finish remaining tasks (Skip one branch, complete other + join) + add session note + atomic complete
    taskStates = completeTask(snapshot.tasks, taskStates, 'task-simmer-gravy', clock.wallNowIso());
    taskStates = skipTask(snapshot.tasks, taskStates, 'task-toast-spices', clock.wallNowIso());
    taskStates = completeTask(
      snapshot.tasks,
      taskStates,
      'task-combine-finish',
      clock.wallNowIso(),
    );

    await notesRepo.createNote(
      { sessionId: session.sessionId, content: 'Toasting spices in parallel saved 5 minutes.' },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );

    const { session: completedSession, history } = await sessionsRepo.completeSession(
      session.sessionId,
      saved.revision,
      {
        activeDurationSeconds: 240,
        taskStates,
        timerStates: { ...recoveredTimers.timers },
        personalRating: 4,
      },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );
    expect(completedSession.status).toBe('Completed');
    expect(history.personalRating).toBe(4);
    expect(await db.cookingHistory.where('sessionId').equals(session.sessionId).count()).toBe(1);

    const linkedNotes = await notesRepo.listByHistoryId(history.historyId);
    expect(linkedNotes).toHaveLength(1);
    expect(linkedNotes[0]?.historyId).toBe(history.historyId);

    // Verify D14 & S7-D4 invariants: snapshot unchanged & recipe-wide personalRatings untouched
    expect(completedSession.recipeSnapshot.baseServings).toBe(4);
    expect(await db.personalRatings.count()).toBe(0);
    expect(await db.personalNotes.count()).toBe(0);

    manager.dispose();
  });

  it('validates legacy v1 snapshots without live catalogue data and blocks stale owners after takeover', async () => {
    const legacy = buildLegacyV1Snapshot();
    expect(validateStoredSessionSnapshot(legacy).valid).toBe(true);
    const allergyEval = evaluateSnapshotAllergies(legacy, []);
    expect(allergyEval.canGuaranteeSafety).toBe(false);

    const session = await sessionsRepo.startSession(
      { recipeId: legacy.recipeId, servings: 4, recipeSnapshot: legacy },
      { now: clock.wallNowIso() },
    );

    const claim1 = await sessionsRepo.claimSessionOwnership({
      sessionId: session.sessionId,
      ownerTabId: 'tab-old',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: clock.wallNowIso(),
    });
    expect(claim1.acquired).toBe(true);

    // Expire lease and grant fencingToken = 2 to new tab
    wallMs += 15_000;
    const claim2 = await sessionsRepo.claimSessionOwnership({
      sessionId: session.sessionId,
      ownerTabId: 'tab-new',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: clock.wallNowIso(),
    });
    expect(claim2.acquired).toBe(true);

    // Old tab cannot persist after takeover
    await expect(
      sessionsRepo.autosaveSession(
        session.sessionId,
        session.revision,
        { servings: 8 },
        { now: clock.wallNowIso(), expectedOwner: { ownerTabId: 'tab-old', fencingToken: 1 } },
      ),
    ).rejects.toThrow(SessionOwnershipLostError);
  });

  it('UX-D1 + UX-D3 + Finding 1: atomic final-task Undo reopens cleanly, preserves notes, prevents duplicate history, and stops linked timers on task finish', async () => {
    const recipe = buildSyntheticFullRecipe();
    const snapshot = buildRecipeSnapshot({
      recipe,
      catalogueVersion: '1.1.0',
      selectedServings: 4,
    });
    const baseStates = buildInitialTaskStates(snapshot.tasks);
    const { taskStates: initialStates, autoStartedTaskId } = applyInitialTaskAutoStart(
      snapshot.tasks,
      baseStates,
      clock.wallNowIso(),
    );
    expect(autoStartedTaskId).toBe('task-prep-base');
    expect(initialStates['task-prep-base']?.status).toBe('Active');

    const session = await sessionsRepo.startSession(
      {
        recipeId: recipe.recipeId,
        servings: 4,
        recipeSnapshot: snapshot,
        taskStates: initialStates,
      },
      { now: clock.wallNowIso() },
    );

    const claim = await sessionsRepo.claimSessionOwnership({
      sessionId: session.sessionId,
      ownerTabId: 'tab-ux',
      lockMode: 'indexeddb_only',
      now: clock.wallNowIso(),
    });
    expect(claim.acquired).toBe(true);
    const owner = {
      ownerTabId: 'tab-ux',
      fencingToken: claim.acquired ? claim.ownership.fencingToken : 1,
    };

    // Start stopwatch + optional countdown on task-prep-base, tick 15s, then finish task -> both stop!
    let sw = createEmptyStopwatchEngineState();
    let taskStates = initialStates;
    ({ stopwatchState: sw, taskStates } = startTaskStopwatch(
      sw,
      taskStates,
      'task-prep-base',
      clock,
    ));
    let timerState = createEmptyTimerEngineState();
    ({ state: timerState } = createTaskTimer(
      timerState,
      { taskId: 'task-prep-base', durationSeconds: 180, timerId: 'tmr-prep', autoStart: true },
      new Set(snapshot.tasks.map((t) => t.taskId)),
      clock,
    ));
    monoMs += 15_000;
    ({ stopwatchState: sw, taskStates } = tickTaskStopwatches(sw, taskStates, clock));
    expect(taskStates['task-prep-base']?.stopwatchElapsedSeconds).toBe(15);

    // Pause/reload check on stopwatches (D13)
    const pausedSw = pauseAllTaskStopwatches(sw, taskStates, clock);
    const recoveredSw = recoverStopwatchesAfterReload(pausedSw.taskStates);
    expect(recoveredSw.taskStates['task-prep-base']?.stopwatchElapsedSeconds).toBe(15);
    expect(recoveredSw.taskStates['task-prep-base']?.stopwatchRunning).toBe(false);

    // Finding 1: finishing task-prep-base stops linked countdown timer
    timerState = stopTimersForTask(timerState, 'task-prep-base', clock);
    expect(timerState.timers['tmr-prep']?.status).toBe('Paused');

    taskStates = completeTask(snapshot.tasks, taskStates, 'task-prep-base', clock.wallNowIso());
    taskStates = startTask(snapshot.tasks, taskStates, 'task-simmer-gravy', clock.wallNowIso());
    taskStates = completeTask(snapshot.tasks, taskStates, 'task-simmer-gravy', clock.wallNowIso());
    taskStates = skipTask(snapshot.tasks, taskStates, 'task-toast-spices', clock.wallNowIso());
    taskStates = completeTask(
      snapshot.tasks,
      taskStates,
      'task-combine-finish',
      clock.wallNowIso(),
    );

    await notesRepo.createNote(
      { sessionId: session.sessionId, content: 'Note before auto-complete' },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );

    // Automatic completion creates 1 history entry with null rating
    const done1 = await sessionsRepo.completeSession(
      session.sessionId,
      session.revision,
      {
        activeDurationSeconds: 120,
        taskStates,
        timerStates: { ...timerState.timers },
        personalRating: null,
      },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );
    expect(await db.cookingHistory.count()).toBe(1);

    // Post-completion enrichment updates existing history row (no duplicate!)
    const enriched = await historyRepo.updatePersonalRating(
      done1.history.historyId,
      done1.history.revision,
      5,
      { now: clock.wallNowIso() },
    );
    expect(enriched.personalRating).toBe(5);
    expect(await db.cookingHistory.count()).toBe(1);

    // Safe atomic final-task Undo reopens session, deletes reverted history, unlinks notes intact
    const undoRes = undoTask(
      snapshot.tasks,
      done1.session.taskStates,
      done1.session.timerStates,
      'task-combine-finish',
      { reopenAsActive: true },
    );
    expect(undoRes.ok).toBe(true);
    if (!undoRes.ok) return;

    const reopened = await sessionsRepo.reopenCompletedSessionForFinalTaskUndo({
      sessionId: done1.session.sessionId,
      historyId: done1.history.historyId,
      expectedSessionRevision: done1.session.revision,
      taskStates: undoRes.taskStates,
      currentTaskId: 'task-combine-finish',
      ownerTabId: 'tab-ux',
      now: clock.wallNowIso(),
    });
    expect(reopened.session.status).toBe('Active');
    expect(reopened.unlinkedNoteCount).toBe(1);
    expect(await db.cookingHistory.count()).toBe(0);
    const notesAfterUndo = await notesRepo.listBySessionId(session.sessionId);
    expect(notesAfterUndo).toHaveLength(1);
    expect(notesAfterUndo[0]?.historyId).toBeNull();
  });
});
