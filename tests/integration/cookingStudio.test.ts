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
  buildInitialInstructionStates,
  buildRecipeSnapshot,
  computeInstructionProgress,
  createEmptyTimerEngineState,
  createStepTimer,
  dismissTimerAlert,
  evaluateSnapshotAllergies,
  finishInstruction,
  getExpiredTimers,
  normalizeSessionToInstructionModel,
  recoverTimersAfterReload,
  resolveAllTimersOnSessionFinish,
  SessionLockManager,
  skipInstruction,
  snoozeTimer,
  tickTimers,
  undoInstruction,
  validateStoredSessionSnapshot,
  type TimerClock,
} from '@/services/cooking';
import { buildLegacyV1Snapshot, buildSyntheticFullRecipe } from '../fixtures/cookingStudioFixtures';

describe('Stage 7 Cooking Studio — V1 Instruction-Driven Persistence & Reliability Integration', () => {
  let db: CookingBuddyDatabase;
  let sessionsRepo: ReturnType<typeof createCookingSessionsRepository>;
  let historyRepo: ReturnType<typeof createCookingHistoryRepository>;
  let notesRepo: ReturnType<typeof createSessionNotesRepository>;
  let monoMs: number;
  let wallMs: number;
  let clock: TimerClock;

  beforeEach(async () => {
    monoMs = 10_000;
    wallMs = Date.parse('2026-12-13T12:00:00.000Z');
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

  it('executes instruction-driven workflow with multiple independent timers, simultaneous expiry, D13 recovery, and exactly-once atomic completion', async () => {
    const recipe = buildSyntheticFullRecipe();
    const snapshot = buildRecipeSnapshot({
      recipe,
      catalogueVersion: '1.1.0',
      selectedServings: 6,
    });
    expect(validateStoredSessionSnapshot(snapshot).valid).toBe(true);
    expect(snapshot.steps).toHaveLength(4);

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

    // 1. Finish step-1, undo step-1, re-finish step-1
    let stepStates = buildInitialInstructionStates(snapshot.steps);
    stepStates = finishInstruction(snapshot.steps, stepStates, 'step-1', clock.wallNowIso());
    expect(computeInstructionProgress(snapshot.steps, stepStates).completedCount).toBe(1);
    stepStates = undoInstruction(snapshot.steps, stepStates, 'step-1');
    expect(computeInstructionProgress(snapshot.steps, stepStates).completedCount).toBe(0);
    stepStates = finishInstruction(snapshot.steps, stepStates, 'step-1', clock.wallNowIso());

    // 2. Create two simultaneous manual timers linked to step-2 and step-3
    const validStepIds = new Set(snapshot.steps.map((s) => s.stepId));
    let timerState = createEmptyTimerEngineState();
    ({ state: timerState } = createStepTimer(
      timerState,
      { taskId: 'step-2', durationSeconds: 120, label: 'Simmer gravy', timerId: 'tmr-gravy', autoStart: true },
      validStepIds,
      clock,
    ));
    ({ state: timerState } = createStepTimer(
      timerState,
      { taskId: 'step-3', durationSeconds: 120, label: 'Toast spices', timerId: 'tmr-spices', autoStart: true },
      validStepIds,
      clock,
    ));

    // 3. Advance monotonic clock by 120s while shifting Date.now() by +3h -> BOTH timers expire simultaneously
    wallMs += 3 * 60 * 60 * 1000;
    monoMs += 120_000;
    const tick = tickTimers(timerState, clock);
    timerState = tick.state;
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-gravy', 'tmr-spices']);
    expect(getExpiredTimers(timerState.timers)).toHaveLength(2);
    // Neither instruction auto-completed on expiry
    expect(stepStates['step-2']?.status).toBe('Ready');
    expect(stepStates['step-3']?.status).toBe('Ready');

    // 4. Dismiss tmr-gravy and snooze tmr-spices independently
    timerState = dismissTimerAlert(timerState, 'tmr-gravy', clock);
    timerState = snoozeTimer(timerState, 'tmr-spices', 60, clock);
    expect(timerState.timers['tmr-gravy']?.status).toBe('Dismissed');
    expect(timerState.timers['tmr-spices']?.status).toBe('Running');
    expect(timerState.timers['tmr-spices']?.snoozeCount).toBe(1);

    // 5. Persist checkpoint & verify D13 hard-crash reload recovery restores Paused at 60s
    const saved = await sessionsRepo.autosaveSession(
      session.sessionId,
      session.revision,
      {
        taskStates: stepStates,
        timerStates: { ...timerState.timers },
        activeDurationSeconds: 120,
      },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );
    const reloaded = await sessionsRepo.getById(session.sessionId);
    const recoveredTimers = recoverTimersAfterReload(reloaded!.timerStates);
    expect(recoveredTimers.timers['tmr-spices']?.status).toBe('Paused');
    expect(recoveredTimers.timers['tmr-spices']?.remainingSeconds).toBe(60);
    expect(recoveredTimers.timers['tmr-spices']?.label).toBe('Toast spices');

    // 6. Finish step-2, skip step-3, finish step-4 -> canFinishCooking === true -> atomic complete
    stepStates = finishInstruction(snapshot.steps, stepStates, 'step-2', clock.wallNowIso());
    stepStates = skipInstruction(snapshot.steps, stepStates, 'step-3', clock.wallNowIso());
    stepStates = finishInstruction(snapshot.steps, stepStates, 'step-4', clock.wallNowIso());
    const finalProg = computeInstructionProgress(snapshot.steps, stepStates);
    expect(finalProg.canFinishCooking).toBe(true);
    expect(finalProg.completedCount).toBe(3);
    expect(finalProg.skippedCount).toBe(1);

    const resolvedTimers = resolveAllTimersOnSessionFinish(recoveredTimers, clock);

    await notesRepo.createNote(
      { sessionId: session.sessionId, content: 'Manual timers worked cleanly.' },
      { now: clock.wallNowIso(), expectedOwner: owner },
    );

    const { session: completedSession, history } = await sessionsRepo.completeSession(
      session.sessionId,
      saved.revision,
      {
        activeDurationSeconds: 240,
        taskStates: stepStates,
        timerStates: { ...resolvedTimers.timers },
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

    // D14 & S7-D4 invariants: snapshot unchanged & recipe-wide personalRatings/personalNotes untouched
    expect(completedSession.recipeSnapshot.baseServings).toBe(4);
    expect(await db.personalRatings.count()).toBe(0);
    expect(await db.personalNotes.count()).toBe(0);

    manager.dispose();
  });

  it('normalizes legacy parallel-task sessions non-destructively and blocks stale owners after takeover (D12)', async () => {
    const legacy = buildLegacyV1Snapshot();
    expect(validateStoredSessionSnapshot(legacy).valid).toBe(true);
    const allergyEval = evaluateSnapshotAllergies(legacy, []);
    expect(allergyEval.canGuaranteeSafety).toBe(false);

    const session = await sessionsRepo.startSession(
      {
        recipeId: legacy.recipeId,
        servings: 4,
        recipeSnapshot: legacy,
        taskStates: {
          'task-prep-base': {
            taskId: 'task-prep-base',
            status: 'Completed',
            completedAt: clock.wallNowIso(),
            skippedAt: null,
          },
          'task-simmer-gravy': {
            taskId: 'task-simmer-gravy',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
          },
        },
        currentTaskId: 'task-simmer-gravy',
      },
      { now: clock.wallNowIso() },
    );

    const normalized = normalizeSessionToInstructionModel(session);
    expect(normalized.wasNormalizedFromLegacy).toBe(true);
    expect(normalized.stepStates['step-1']?.status).toBe('Completed');
    expect(normalized.currentStepId).toBe('step-2');

    const claim1 = await sessionsRepo.claimSessionOwnership({
      sessionId: session.sessionId,
      ownerTabId: 'tab-old',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: clock.wallNowIso(),
    });
    expect(claim1.acquired).toBe(true);

    wallMs += 15_000;
    const claim2 = await sessionsRepo.claimSessionOwnership({
      sessionId: session.sessionId,
      ownerTabId: 'tab-new',
      lockMode: 'storage_lease',
      leaseDurationMs: 12_000,
      now: clock.wallNowIso(),
    });
    expect(claim2.acquired).toBe(true);

    await expect(
      sessionsRepo.autosaveSession(
        session.sessionId,
        session.revision,
        { servings: 8 },
        { now: clock.wallNowIso(), expectedOwner: { ownerTabId: 'tab-old', fencingToken: 1 } },
      ),
    ).rejects.toThrow(SessionOwnershipLostError);
  });
});
