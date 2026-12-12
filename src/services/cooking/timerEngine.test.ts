import { describe, expect, it } from 'vitest';
import {
  cancelTimer,
  createEmptyStopwatchEngineState,
  createEmptyTimerEngineState,
  createTaskTimer,
  dismissTimerAlert,
  formatTimerDuration,
  getExpiredTimers,
  getRemainingTimersForTask,
  hasExpiredTimerForTask,
  pauseAllRunningTimers,
  pauseAllTaskStopwatches,
  pauseTimer,
  recoverStopwatchesAfterReload,
  recoverTimersAfterReload,
  resetTimer,
  resolveTimersForTask,
  resumeActiveTaskStopwatches,
  resumeTimer,
  snoozeTimer,
  startTaskStopwatch,
  startTimer,
  stopTimersForTask,
  tickTaskStopwatches,
  tickTimers,
  type TimerClock,
} from './timerEngine';
import type { SnapshotTask, TaskStateRecord } from '@/database/types';

function createFakeClock(
  initialMonoMs = 1_000,
  initialWallMs = Date.parse('2026-12-12T10:00:00.000Z'),
) {
  let monoMs = initialMonoMs;
  let wallMs = initialWallMs;
  const clock: TimerClock = {
    monotonicNowMs: () => monoMs,
    wallNowIso: () => new Date(wallMs).toISOString(),
  };
  return {
    clock,
    advanceMono(deltaMs: number) {
      monoMs += deltaMs;
      wallMs += deltaMs;
    },
    shiftWallClockOnly(deltaMs: number) {
      wallMs += deltaMs;
    },
  };
}

const VALID_TASKS = new Set(['task-1', 'task-2', 'task-3']);

describe('timerEngine (D13 monotonic, S7-D1 task-linked, D10 simultaneous alerts)', () => {
  it('enforces strict taskId binding and rejects standalone or invalid-duration timers', () => {
    const { clock } = createFakeClock();
    const empty = createEmptyTimerEngineState();

    expect(() =>
      createTaskTimer(empty, { taskId: '', durationSeconds: 60 }, VALID_TASKS, clock),
    ).toThrowError(/Standalone timers are not supported/);
    expect(() =>
      createTaskTimer(empty, { taskId: 'task-unknown', durationSeconds: 60 }, VALID_TASKS, clock),
    ).toThrowError(/valid recipe taskId/);
    expect(() =>
      createTaskTimer(empty, { taskId: 'task-1', durationSeconds: 0 }, VALID_TASKS, clock),
    ).toThrowError(/between 1/);
  });

  it('tracks countdown accurately with performance.now() across throttled ticks and +-2h Date.now() wall-clock jumps', () => {
    const fake = createFakeClock();
    const initial = createTaskTimer(
      createEmptyTimerEngineState(),
      { taskId: 'task-1', durationSeconds: 120, timerId: 'tmr-1', autoStart: true },
      VALID_TASKS,
      fake.clock,
    );
    let state = initial.state;
    expect(initial.timer.status).toBe('Running');

    // Simulate a sudden +2 hour wall-clock jump (device clock adjustment) with only 5s monotonic elapsed
    fake.shiftWallClockOnly(2 * 60 * 60 * 1000);
    fake.advanceMono(5_000);
    let tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(115);
    expect(state.timers['tmr-1']?.status).toBe('Running');
    expect(tick.newlyExpiredTimerIds).toEqual([]);

    // Simulate a -2 hour wall-clock jump + throttled 45s tick gap (zero drift)
    fake.shiftWallClockOnly(-2 * 60 * 60 * 1000);
    fake.advanceMono(45_000);
    tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(70);

    // Pause, shift wall clock again, resume, finish
    state = pauseTimer(state, 'tmr-1', fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Paused');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(70);

    fake.shiftWallClockOnly(3 * 60 * 60 * 1000);
    fake.advanceMono(30_000); // elapsed while paused must not count
    state = resumeTimer(state, 'tmr-1', fake.clock);
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(70);

    fake.advanceMono(70_000);
    tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.status).toBe('Expired');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(0);
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-1']);
  });

  it('handles 3 simultaneous expirations with completely isolated Dismiss and Snooze controls', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();

    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-1', durationSeconds: 60, timerId: 'tmr-a', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-2', durationSeconds: 60, timerId: 'tmr-b', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-3', durationSeconds: 60, timerId: 'tmr-c', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));

    fake.advanceMono(60_000);
    const tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-a', 'tmr-b', 'tmr-c']);
    expect(getExpiredTimers(state.timers).map((t) => t.timerId)).toEqual([
      'tmr-a',
      'tmr-b',
      'tmr-c',
    ]);

    // Dismissing tmr-a leaves tmr-b and tmr-c Expired
    state = dismissTimerAlert(state, 'tmr-a', fake.clock);
    expect(state.timers['tmr-a']?.status).toBe('Dismissed');
    expect(getExpiredTimers(state.timers).map((t) => t.timerId)).toEqual(['tmr-b', 'tmr-c']);

    // Snoozing tmr-b restarts ONLY tmr-b for 60s and increments snoozeCount; tmr-c stays Expired
    state = snoozeTimer(state, 'tmr-b', 60, fake.clock);
    expect(state.timers['tmr-b']?.status).toBe('Running');
    expect(state.timers['tmr-b']?.remainingSeconds).toBe(60);
    expect(state.timers['tmr-b']?.snoozeCount).toBe(1);
    expect(state.timers['tmr-c']?.status).toBe('Expired');
    expect(getExpiredTimers(state.timers).map((t) => t.timerId)).toEqual(['tmr-c']);
  });

  it('D13 hard-crash recovery restores persisted Running timers to Paused at exact persisted remainingSeconds without Date.now() deltas', () => {
    const recovered = recoverTimersAfterReload({
      'tmr-running': {
        timerId: 'tmr-running',
        taskId: 'task-1',
        totalDurationSeconds: 300,
        remainingSeconds: 185,
        status: 'Running',
        // Even if lastSavedAt is hours in the past (crash or device sleep), NEVER subtract Date.now() - lastSavedAt
        lastSavedAt: '2026-12-12T06:00:00.000Z',
        snoozeCount: 0,
      },
      'tmr-expired': {
        timerId: 'tmr-expired',
        taskId: 'task-2',
        totalDurationSeconds: 60,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: '2026-12-12T06:05:00.000Z',
        snoozeCount: 1,
      },
    });

    expect(recovered.anchors).toEqual({});
    expect(recovered.timers['tmr-running']?.status).toBe('Paused');
    expect(recovered.timers['tmr-running']?.remainingSeconds).toBe(185);
    expect(recovered.timers['tmr-expired']?.status).toBe('Expired');
  });

  it('supports pauseAllRunningTimers, resetTimer, cancelTimer, and clean formatting', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-1', durationSeconds: 90, timerId: 'tmr-1', autoStart: false },
      VALID_TASKS,
      fake.clock,
    ));
    state = startTimer(state, 'tmr-1', fake.clock);
    fake.advanceMono(15_000);
    state = pauseAllRunningTimers(state, fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Paused');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(75);

    state = resetTimer(state, 'tmr-1', fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Idle');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(90);

    state = cancelTimer(state, 'tmr-1');
    expect(state.timers['tmr-1']).toBeUndefined();

    expect(formatTimerDuration(65)).toBe('01:05');
    expect(formatTimerDuration(3661)).toBe('01:01:01');
  });

  it('Finding 1 (Blueprint §8.2): stopTimersForTask stops running timers for that task only', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-1', durationSeconds: 120, timerId: 'tmr-1', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-2', durationSeconds: 180, timerId: 'tmr-2', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));

    fake.advanceMono(10_000);
    state = stopTimersForTask(state, 'task-1', fake.clock);

    expect(state.timers['tmr-1']?.status).toBe('Paused');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(110);
    expect(state.anchors['tmr-1']).toBeUndefined();
    // Parallel task-2 timer remains untouched and Running!
    expect(state.timers['tmr-2']?.status).toBe('Running');
    expect(state.anchors['tmr-2']).toBeDefined();
  });

  it('supports getRemainingTimersForTask, hasExpiredTimerForTask, and resolveTimersForTask without disturbing parallel tasks', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-1', durationSeconds: 60, timerId: 'tmr-1', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));
    ({ state } = createTaskTimer(
      state,
      { taskId: 'task-2', durationSeconds: 10, timerId: 'tmr-2', autoStart: true },
      VALID_TASKS,
      fake.clock,
    ));

    fake.advanceMono(10_500);
    const tick = tickTimers(state, fake.clock);
    state = tick.state;

    expect(getRemainingTimersForTask(state.timers, 'task-1')).toHaveLength(1);
    expect(hasExpiredTimerForTask(state.timers, 'task-1')).toBe(false);
    expect(getRemainingTimersForTask(state.timers, 'task-2')).toHaveLength(0);
    expect(hasExpiredTimerForTask(state.timers, 'task-2')).toBe(true);

    state = resolveTimersForTask(state, 'task-1', fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Dismissed');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(0);
    expect(state.anchors['tmr-1']).toBeUndefined();
    expect(hasExpiredTimerForTask(state.timers, 'task-2')).toBe(true);

    state = resolveTimersForTask(state, 'task-2', fake.clock);
    expect(state.timers['tmr-2']?.status).toBe('Dismissed');
    expect(hasExpiredTimerForTask(state.timers, 'task-2')).toBe(false);
  });

  it('UX-D3 + D13: monotonic per-task stopwatches run concurrently, resist wall-clock jumps, pause/resume cleanly, and recover paused on reload', () => {
    const fake = createFakeClock();
    const tasks: SnapshotTask[] = [
      {
        taskId: 'task-1',
        stepId: 'step-1',
        order: 1,
        dependsOn: [],
        stopwatchEligible: true,
        durationSeconds: null,
        durationSource: 'unspecified',
      },
      {
        taskId: 'task-2',
        stepId: 'step-2',
        order: 2,
        dependsOn: [],
        stopwatchEligible: false,
        durationSeconds: null,
        durationSource: 'unspecified',
      },
    ];
    let taskStates: Record<string, TaskStateRecord> = {
      'task-1': {
        taskId: 'task-1',
        status: 'Active',
        completedAt: null,
        skippedAt: null,
        startedAt: fake.clock.wallNowIso(),
        stopwatchElapsedSeconds: 0,
        stopwatchRunning: false,
      },
      'task-2': {
        taskId: 'task-2',
        status: 'Active',
        completedAt: null,
        skippedAt: null,
        startedAt: fake.clock.wallNowIso(),
        stopwatchElapsedSeconds: 0,
        stopwatchRunning: false,
      },
    };
    let sw = createEmptyStopwatchEngineState();

    ({ stopwatchState: sw, taskStates } = startTaskStopwatch(sw, taskStates, 'task-1', fake.clock));
    fake.advanceMono(12_400);
    // Jump wall clock forward 3 hours — monotonic stopwatch must be completely immune!
    fake.shiftWallClockOnly(3 * 60 * 60 * 1000);
    const ticked = tickTaskStopwatches(sw, taskStates, fake.clock);
    expect(ticked.changed).toBe(true);
    expect(ticked.taskStates['task-1']?.stopwatchElapsedSeconds).toBe(12);

    // Pause all on Session Pause
    const paused = pauseAllTaskStopwatches(ticked.stopwatchState, ticked.taskStates, fake.clock);
    expect(paused.taskStates['task-1']?.stopwatchRunning).toBe(false);
    expect(paused.taskStates['task-1']?.stopwatchElapsedSeconds).toBe(12);

    // Resume only restarts stopwatch-eligible Active tasks (NOT task-2 action-only!)
    const resumed = resumeActiveTaskStopwatches(tasks, paused.taskStates, fake.clock);
    expect(resumed.taskStates['task-1']?.stopwatchRunning).toBe(true);
    expect(resumed.taskStates['task-2']?.stopwatchRunning).toBe(false);

    // D13 hard-reload recovery restores exact elapsed seconds in Paused state
    const recovered = recoverStopwatchesAfterReload(resumed.taskStates);
    expect(recovered.taskStates['task-1']?.stopwatchRunning).toBe(false);
    expect(recovered.taskStates['task-1']?.stopwatchElapsedSeconds).toBe(12);
    expect(recovered.stopwatchState.anchors).toEqual({});
  });
});
