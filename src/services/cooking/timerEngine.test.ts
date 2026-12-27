import { describe, expect, it } from 'vitest';
import type { SnapshotStep } from '@/database/types';
import {
  cancelRunningTimersForStep,
  cancelTimer,
  createEmptyTimerEngineState,
  createStepTimer,
  DEFAULT_TIMER_MINUTES,
  dismissTimerAlert,
  formatTimerDuration,
  getExpiredTimers,
  getRunningTimersForStep,
  getTimerDisplayLabel,
  getVisibleTimersForStep,
  getVisibleTimersSorted,
  hasActiveTimerForStep,
  hasExpiredTimerForTask,
  pauseAllRunningTimers,
  pauseTimer,
  recoverTimersAfterReload,
  resetTimer,
  resolveAllTimersOnSessionFinish,
  resumeTimer,
  snoozeTimer,
  startTimer,
  tickTimers,
  TIMER_PRESET_MINUTES,
  type TimerClock,
} from './timerEngine';

function createFakeClock(
  initialMonoMs = 1_000,
  initialWallMs = Date.parse('2026-12-13T10:00:00.000Z'),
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

const VALID_STEPS = new Set(['step-1', 'step-2', 'step-3']);
const SAMPLE_STEPS: SnapshotStep[] = [
  {
    stepId: 'step-1',
    order: 1,
    text: 'Boil water',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
  {
    stepId: 'step-2',
    order: 2,
    text: 'Simmer curry',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
  {
    stepId: 'step-3',
    order: 3,
    text: 'Rest and garnish',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
];

describe('timerEngine (V1 manual instruction-linked timers, D13 monotonic, D10 simultaneous alerts)', () => {
  it('exposes exact V1 default duration (5m) and quick presets (5/10/15/20/30/45m)', () => {
    expect(DEFAULT_TIMER_MINUTES).toBe(5);
    expect(TIMER_PRESET_MINUTES).toEqual([5, 10, 15, 20, 30, 45]);
  });

  it('enforces strict stepId binding, optional custom labels, and rejects standalone or invalid-duration timers', () => {
    const { clock } = createFakeClock();
    const empty = createEmptyTimerEngineState();

    expect(() =>
      createStepTimer(empty, { taskId: '', durationSeconds: 60 }, VALID_STEPS, clock),
    ).toThrowError(/Standalone timers are not supported/);
    expect(() =>
      createStepTimer(empty, { taskId: 'step-unknown', durationSeconds: 60 }, VALID_STEPS, clock),
    ).toThrowError(/valid recipe instruction stepId/);
    expect(() =>
      createStepTimer(empty, { taskId: 'step-1', durationSeconds: 0 }, VALID_STEPS, clock),
    ).toThrowError(/between 1/);

    const labeled = createStepTimer(
      empty,
      { taskId: 'step-2', durationSeconds: 300, label: '  Simmer gravy  ', autoStart: true },
      VALID_STEPS,
      clock,
    );
    expect(labeled.timer.label).toBe('Simmer gravy');
    expect(getTimerDisplayLabel(labeled.timer, SAMPLE_STEPS)).toBe('Simmer gravy');

    const unlabeled = createStepTimer(
      labeled.state,
      { taskId: 'step-1', durationSeconds: 120, autoStart: true },
      VALID_STEPS,
      clock,
    );
    expect(unlabeled.timer.label).toBeUndefined();
    expect(getTimerDisplayLabel(unlabeled.timer, SAMPLE_STEPS)).toBe('Step 1 Timer');
  });

  it('tracks countdown accurately with performance.now() across throttled ticks and +-2h Date.now() wall-clock jumps', () => {
    const fake = createFakeClock();
    const initial = createStepTimer(
      createEmptyTimerEngineState(),
      { taskId: 'step-1', durationSeconds: 120, timerId: 'tmr-1', autoStart: true },
      VALID_STEPS,
      fake.clock,
    );
    let state = initial.state;
    expect(initial.timer.status).toBe('Running');

    fake.shiftWallClockOnly(2 * 60 * 60 * 1000);
    fake.advanceMono(5_000);
    let tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(115);

    fake.shiftWallClockOnly(-2 * 60 * 60 * 1000);
    fake.advanceMono(45_000);
    tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(70);

    state = pauseTimer(state, 'tmr-1', fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Paused');

    fake.shiftWallClockOnly(3 * 60 * 60 * 1000);
    fake.advanceMono(30_000);
    state = resumeTimer(state, 'tmr-1', fake.clock);
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(70);

    fake.advanceMono(70_000);
    tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(state.timers['tmr-1']?.status).toBe('Expired');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(0);
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-1']);
  });

  it('handles 3 simultaneous expirations with completely isolated Dismiss, Snooze, and deterministic visible ordering', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();

    ({ state } = createStepTimer(
      state,
      { taskId: 'step-1', durationSeconds: 60, timerId: 'tmr-a', autoStart: true },
      VALID_STEPS,
      fake.clock,
    ));
    ({ state } = createStepTimer(
      state,
      { taskId: 'step-2', durationSeconds: 60, timerId: 'tmr-b', autoStart: true },
      VALID_STEPS,
      fake.clock,
    ));
    ({ state } = createStepTimer(
      state,
      { taskId: 'step-3', durationSeconds: 180, timerId: 'tmr-c', autoStart: true },
      VALID_STEPS,
      fake.clock,
    ));

    fake.advanceMono(60_000);
    const tick = tickTimers(state, fake.clock);
    state = tick.state;
    expect(tick.newlyExpiredTimerIds).toEqual(['tmr-a', 'tmr-b']);
    expect(getExpiredTimers(state.timers).map((t) => t.timerId)).toEqual(['tmr-a', 'tmr-b']);
    expect(getVisibleTimersSorted(state.timers).map((t) => t.timerId)).toEqual([
      'tmr-a',
      'tmr-b',
      'tmr-c',
    ]);
    expect(hasExpiredTimerForTask(state.timers, 'step-1')).toBe(true);
    expect(hasActiveTimerForStep(state.timers, 'step-3')).toBe(true);

    // Dismissing tmr-a removes it from visible active timers while leaving tmr-b Expired & tmr-c Running
    state = dismissTimerAlert(state, 'tmr-a', fake.clock);
    expect(state.timers['tmr-a']?.status).toBe('Dismissed');
    expect(getVisibleTimersSorted(state.timers).map((t) => t.timerId)).toEqual(['tmr-b', 'tmr-c']);

    // Snoozing tmr-b restarts ONLY tmr-b
    state = snoozeTimer(state, 'tmr-b', 60, fake.clock);
    expect(state.timers['tmr-b']?.status).toBe('Running');
    expect(state.timers['tmr-b']?.snoozeCount).toBe(1);
    // Visible order now sorts Running by shortest remaining first (tmr-b 60s < tmr-c 120s)
    expect(getVisibleTimersSorted(state.timers).map((t) => t.timerId)).toEqual(['tmr-b', 'tmr-c']);
  });

  it('D13 hard-crash recovery restores persisted Running timers to Paused at exact persisted remainingSeconds without Date.now() deltas', () => {
    const recovered = recoverTimersAfterReload({
      'tmr-running': {
        timerId: 'tmr-running',
        taskId: 'step-1',
        label: 'Boil milk',
        totalDurationSeconds: 300,
        remainingSeconds: 185,
        status: 'Running',
        lastSavedAt: '2026-12-12T06:00:00.000Z',
        snoozeCount: 0,
      },
      'tmr-expired': {
        timerId: 'tmr-expired',
        taskId: 'step-2',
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
    expect(recovered.timers['tmr-running']?.label).toBe('Boil milk');
    expect(recovered.timers['tmr-expired']?.status).toBe('Expired');
  });

  it('supports pauseAllRunningTimers, resetTimer, cancelTimer, resolveAllTimersOnSessionFinish, and clean formatting', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();
    ({ state } = createStepTimer(
      state,
      { taskId: 'step-1', durationSeconds: 90, timerId: 'tmr-1', autoStart: false },
      VALID_STEPS,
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

    state = startTimer(state, 'tmr-1', fake.clock);
    state = resolveAllTimersOnSessionFinish(state, fake.clock);
    expect(state.timers['tmr-1']?.status).toBe('Dismissed');
    expect(state.timers['tmr-1']?.remainingSeconds).toBe(0);
    expect(state.anchors).toEqual({});

    state = cancelTimer(state, 'tmr-1');
    expect(state.timers['tmr-1']).toBeUndefined();

    expect(formatTimerDuration(65)).toBe('01:05');
    expect(formatTimerDuration(3661)).toBe('01:01:01');
  });

  it('identifies running timers per step and cancels ONLY running timers belonging to that step while preserving other steps and non-running timers', () => {
    const fake = createFakeClock();
    let state = createEmptyTimerEngineState();

    ({ state } = createStepTimer(
      state,
      {
        taskId: 'step-1',
        durationSeconds: 180,
        timerId: 'tmr-s1-run-a',
        label: 'Boil base',
        autoStart: true,
      },
      VALID_STEPS,
      fake.clock,
    ));
    ({ state } = createStepTimer(
      state,
      {
        taskId: 'step-1',
        durationSeconds: 90,
        timerId: 'tmr-s1-paused',
        label: 'Paused prep',
        autoStart: true,
      },
      VALID_STEPS,
      fake.clock,
    ));
    state = pauseTimer(state, 'tmr-s1-paused', fake.clock);

    ({ state } = createStepTimer(
      state,
      {
        taskId: 'step-2',
        durationSeconds: 240,
        timerId: 'tmr-s2-run',
        label: 'Simmer sauce',
        autoStart: true,
      },
      VALID_STEPS,
      fake.clock,
    ));
    ({ state } = createStepTimer(
      state,
      {
        taskId: 'step-3',
        durationSeconds: 120,
        timerId: 'tmr-s3-run',
        label: 'Steam rice',
        autoStart: true,
      },
      VALID_STEPS,
      fake.clock,
    ));

    expect(getRunningTimersForStep(state.timers, 'step-1').map((t) => t.timerId)).toEqual([
      'tmr-s1-run-a',
    ]);
    expect(getVisibleTimersForStep(state.timers, 'step-1').map((t) => t.timerId)).toEqual([
      'tmr-s1-run-a',
      'tmr-s1-paused',
    ]);

    // Cancelling step-1's running timers removes ONLY tmr-s1-run-a
    const next = cancelRunningTimersForStep(state, 'step-1');
    expect(next.timers['tmr-s1-run-a']).toBeUndefined();
    expect(next.anchors['tmr-s1-run-a']).toBeUndefined();
    expect(next.timers['tmr-s1-paused']?.status).toBe('Paused');
    expect(next.timers['tmr-s2-run']?.status).toBe('Running');
    expect(next.anchors['tmr-s2-run']).toBeDefined();
    expect(next.timers['tmr-s3-run']?.status).toBe('Running');
    expect(next.anchors['tmr-s3-run']).toBeDefined();

    // No-op when step has no running timers
    expect(cancelRunningTimersForStep(next, 'step-1')).toBe(next);
  });
});
