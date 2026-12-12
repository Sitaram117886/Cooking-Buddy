import { generateRecordId } from '@/database/db';
import type {
  IsoTimestamp,
  SnapshotTask,
  TaskStateRecord,
  TimerStateRecord,
} from '@/database/types';
import { isTaskStopwatchEligible } from './taskDagEngine';

export const MAX_TIMER_DURATION_SECONDS = 24 * 60 * 60; // 24 hours

export interface TimerClock {
  /** Monotonic elapsed clock (defaults to performance.now(); immune to wall-clock jumps). */
  monotonicNowMs(): number;
  /** Wall-clock ISO string strictly for metadata timestamps (never used for countdown deltas). */
  wallNowIso(): IsoTimestamp;
}

export const defaultTimerClock: TimerClock = {
  monotonicNowMs: () => (typeof performance !== 'undefined' ? performance.now() : 0),
  wallNowIso: () => new Date().toISOString(),
};

export interface RuntimeTimerAnchor {
  readonly timerId: string;
  readonly anchorMonotonicMs: number;
  readonly anchorRemainingMs: number;
}

export interface TimerEngineState {
  readonly timers: Readonly<Record<string, TimerStateRecord>>;
  readonly anchors: Readonly<Record<string, RuntimeTimerAnchor>>;
}

export interface TimerTickResult {
  readonly state: TimerEngineState;
  readonly newlyExpiredTimerIds: readonly string[];
  readonly changed: boolean;
}

export function createEmptyTimerEngineState(): TimerEngineState {
  return { timers: {}, anchors: {} };
}

/**
 * D13 locked crash / reload recovery:
 * Restores every timer from its last successfully persisted `remainingSeconds`.
 * Any timer persisted in `Running` status is ALWAYS placed into `Paused` status
 * without ever subtracting `(Date.now() - lastSavedAt)`.
 */
export function recoverTimersAfterReload(
  persistedTimers: Readonly<Record<string, TimerStateRecord>>,
): TimerEngineState {
  const recovered: Record<string, TimerStateRecord> = {};
  for (const [id, timer] of Object.entries(persistedTimers)) {
    if (timer.status === 'Running') {
      recovered[id] = {
        ...timer,
        status: 'Paused',
        remainingSeconds: Math.max(0, Math.floor(timer.remainingSeconds)),
      };
    } else {
      recovered[id] = { ...timer };
    }
  }
  return {
    timers: recovered,
    anchors: {},
  };
}

/**
 * S7-D1: Creates a timer strictly bound to an existing recipe task (`taskId`).
 * Rejects missing/unknown task IDs (zero standalone timers) and invalid durations.
 */
export function createTaskTimer(
  state: TimerEngineState,
  params: {
    taskId: string;
    durationSeconds: number;
    timerId?: string;
    autoStart?: boolean;
  },
  validTaskIds: ReadonlySet<string>,
  clock: TimerClock = defaultTimerClock,
): { state: TimerEngineState; timer: TimerStateRecord } {
  if (!params.taskId || !validTaskIds.has(params.taskId)) {
    throw new Error(
      `Timer must be linked to a valid recipe taskId (received "${params.taskId}"). Standalone timers are not supported.`,
    );
  }
  const duration = Math.round(params.durationSeconds);
  if (!Number.isInteger(duration) || duration <= 0 || duration > MAX_TIMER_DURATION_SECONDS) {
    throw new Error(
      `Timer duration must be between 1 and ${MAX_TIMER_DURATION_SECONDS} seconds (received ${params.durationSeconds}).`,
    );
  }

  const timerId = params.timerId ?? generateRecordId('tmr');
  const nowIso = clock.wallNowIso();
  const baseTimer: TimerStateRecord = {
    timerId,
    taskId: params.taskId,
    totalDurationSeconds: duration,
    remainingSeconds: duration,
    status: 'Idle',
    lastSavedAt: nowIso,
    snoozeCount: 0,
  };

  let nextState: TimerEngineState = {
    timers: { ...state.timers, [timerId]: baseTimer },
    anchors: { ...state.anchors },
  };

  if (params.autoStart) {
    nextState = startTimer(nextState, timerId, clock);
  }

  return {
    state: nextState,
    timer: nextState.timers[timerId]!,
  };
}

/** Computes exact remaining milliseconds for a timer using its monotonic anchor. */
export function computeRemainingMs(
  timer: TimerStateRecord,
  anchor: RuntimeTimerAnchor | undefined,
  clock: TimerClock = defaultTimerClock,
): number {
  if (timer.status !== 'Running' || !anchor) {
    return Math.max(0, timer.remainingSeconds * 1000);
  }
  const elapsedMs = Math.max(0, clock.monotonicNowMs() - anchor.anchorMonotonicMs);
  return Math.max(0, anchor.anchorRemainingMs - elapsedMs);
}

/** Starts an Idle or Paused timer with a fresh monotonic anchor. */
export function startTimer(
  state: TimerEngineState,
  timerId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer) {
    return state;
  }
  if (timer.status === 'Running') {
    return state;
  }
  if (timer.remainingSeconds <= 0) {
    return state;
  }

  const nowMono = clock.monotonicNowMs();
  const nowIso = clock.wallNowIso();
  const updated: TimerStateRecord = {
    ...timer,
    status: 'Running',
    lastSavedAt: nowIso,
  };

  return {
    timers: { ...state.timers, [timerId]: updated },
    anchors: {
      ...state.anchors,
      [timerId]: {
        timerId,
        anchorMonotonicMs: nowMono,
        anchorRemainingMs: timer.remainingSeconds * 1000,
      },
    },
  };
}

/** Advances all running timers independently using monotonic elapsed time (immune to interval drift & wall-clock shifts). */
export function tickTimers(
  state: TimerEngineState,
  clock: TimerClock = defaultTimerClock,
): TimerTickResult {
  let changed = false;
  const newlyExpiredTimerIds: string[] = [];
  const nextTimers: Record<string, TimerStateRecord> = { ...state.timers };
  const nextAnchors: Record<string, RuntimeTimerAnchor> = { ...state.anchors };
  const nowIso = clock.wallNowIso();

  for (const [timerId, timer] of Object.entries(state.timers)) {
    if (timer.status !== 'Running') {
      continue;
    }
    const anchor = state.anchors[timerId];
    if (!anchor) {
      // Defensive: re-anchor if a running timer somehow lacks a runtime anchor
      nextAnchors[timerId] = {
        timerId,
        anchorMonotonicMs: clock.monotonicNowMs(),
        anchorRemainingMs: timer.remainingSeconds * 1000,
      };
      changed = true;
      continue;
    }

    const remainingMs = computeRemainingMs(timer, anchor, clock);
    if (remainingMs <= 0) {
      nextTimers[timerId] = {
        ...timer,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: nowIso,
      };
      delete nextAnchors[timerId];
      newlyExpiredTimerIds.push(timerId);
      changed = true;
    } else {
      const nextSeconds = Math.ceil(remainingMs / 1000);
      if (nextSeconds !== timer.remainingSeconds) {
        nextTimers[timerId] = {
          ...timer,
          remainingSeconds: nextSeconds,
          lastSavedAt: nowIso,
        };
        changed = true;
      }
    }
  }

  if (!changed) {
    return { state, newlyExpiredTimerIds, changed: false };
  }

  return {
    state: { timers: nextTimers, anchors: nextAnchors },
    newlyExpiredTimerIds,
    changed: true,
  };
}

/** Pauses a single running timer, freezing its exact monotonic remaining seconds. */
export function pauseTimer(
  state: TimerEngineState,
  timerId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer || timer.status !== 'Running') {
    return state;
  }

  const remainingMs = computeRemainingMs(timer, state.anchors[timerId], clock);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const nextAnchors = { ...state.anchors };
  delete nextAnchors[timerId];

  const nowIso = clock.wallNowIso();
  const nextStatus = remainingSeconds <= 0 ? 'Expired' : 'Paused';

  return {
    timers: {
      ...state.timers,
      [timerId]: {
        ...timer,
        remainingSeconds,
        status: nextStatus,
        lastSavedAt: nowIso,
      },
    },
    anchors: nextAnchors,
  };
}

/** Pauses all running timers atomically (e.g., on Session Pause, Take Over handoff, or visibility hide). */
export function pauseAllRunningTimers(
  state: TimerEngineState,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  let next = state;
  for (const timer of Object.values(state.timers)) {
    if (timer.status === 'Running') {
      next = pauseTimer(next, timer.timerId, clock);
    }
  }
  return next;
}

/**
 * Blueprint §8.2 (Finding 1 fix): stops all active/running countdown timers linked to
 * `taskId` when that task is completed or skipped, freezing their exact remaining time.
 */
export function stopTimersForTask(
  state: TimerEngineState,
  taskId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  let next = state;
  for (const timer of Object.values(state.timers)) {
    if (timer.taskId === taskId && timer.status === 'Running') {
      next = pauseTimer(next, timer.timerId, clock);
    }
  }
  return next;
}

/**
 * Returns all countdown timers linked to `taskId` that still have remaining time
 * (`Running` or `Paused` with `remainingSeconds > 0`), used to trigger Early Completion Confirmation.
 */
export function getRemainingTimersForTask(
  timers: Readonly<Record<string, TimerStateRecord>>,
  taskId: string,
): TimerStateRecord[] {
  return Object.values(timers).filter(
    (timer) =>
      timer.taskId === taskId &&
      (timer.status === 'Running' || timer.status === 'Paused') &&
      timer.remainingSeconds > 0,
  );
}

/**
 * Returns true if any timer linked to `taskId` is currently in `Expired` status
 * (drives independent per-task neon-blue expiry highlight).
 */
export function hasExpiredTimerForTask(
  timers: Readonly<Record<string, TimerStateRecord>>,
  taskId: string,
): boolean {
  return Object.values(timers).some(
    (timer) => timer.taskId === taskId && timer.status === 'Expired',
  );
}

/**
 * Atomically resolves all active/paused/expired countdown timers linked to `taskId` when the
 * user explicitly completes (including confirmed early completion) or skips that task:
 * - Stops running timers, discards remaining countdown (`remainingSeconds: 0`), and transitions
 *   `Running | Paused | Expired | Idle` timers for `taskId` to `Dismissed`.
 * - Leaves all timers linked to other parallel tasks completely untouched.
 */
export function resolveTimersForTask(
  state: TimerEngineState,
  taskId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  let changed = false;
  const nextTimers: Record<string, TimerStateRecord> = { ...state.timers };
  const nextAnchors: Record<string, RuntimeTimerAnchor> = { ...state.anchors };
  const nowIso = clock.wallNowIso();

  for (const [timerId, timer] of Object.entries(state.timers)) {
    if (timer.taskId !== taskId) {
      continue;
    }
    if (timer.status !== 'Dismissed' || timer.remainingSeconds > 0 || nextAnchors[timerId]) {
      nextTimers[timerId] = {
        ...timer,
        remainingSeconds: 0,
        status: 'Dismissed',
        lastSavedAt: nowIso,
      };
      delete nextAnchors[timerId];
      changed = true;
    }
  }

  if (!changed) {
    return state;
  }

  return {
    timers: nextTimers,
    anchors: nextAnchors,
  };
}

/** Resumes a Paused or Idle timer cleanly from its stored remainingSeconds. */
export function resumeTimer(
  state: TimerEngineState,
  timerId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer || (timer.status !== 'Paused' && timer.status !== 'Idle')) {
    return state;
  }
  return startTimer(state, timerId, clock);
}

/** Resets a timer back to its full totalDurationSeconds in Idle status. */
export function resetTimer(
  state: TimerEngineState,
  timerId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer) {
    return state;
  }
  const nextAnchors = { ...state.anchors };
  delete nextAnchors[timerId];
  return {
    timers: {
      ...state.timers,
      [timerId]: {
        ...timer,
        remainingSeconds: timer.totalDurationSeconds,
        status: 'Idle',
        lastSavedAt: clock.wallNowIso(),
      },
    },
    anchors: nextAnchors,
  };
}

/** Removes a timer from active timer states (note: caller preserves task.startedAt!). */
export function cancelTimer(state: TimerEngineState, timerId: string): TimerEngineState {
  if (!state.timers[timerId]) {
    return state;
  }
  const nextTimers = { ...state.timers };
  const nextAnchors = { ...state.anchors };
  delete nextTimers[timerId];
  delete nextAnchors[timerId];
  return { timers: nextTimers, anchors: nextAnchors };
}

/**
 * Snoozes a single Expired timer independently without affecting any other timer (Blueprint §8.2, D10).
 */
export function snoozeTimer(
  state: TimerEngineState,
  timerId: string,
  snoozeDurationSeconds: number,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer || timer.status !== 'Expired') {
    return state;
  }
  const duration = Math.max(1, Math.round(snoozeDurationSeconds));
  const nowMono = clock.monotonicNowMs();
  const nowIso = clock.wallNowIso();

  return {
    timers: {
      ...state.timers,
      [timerId]: {
        ...timer,
        remainingSeconds: duration,
        status: 'Running',
        snoozeCount: timer.snoozeCount + 1,
        lastSavedAt: nowIso,
      },
    },
    anchors: {
      ...state.anchors,
      [timerId]: {
        timerId,
        anchorMonotonicMs: nowMono,
        anchorRemainingMs: duration * 1000,
      },
    },
  };
}

/** Dismisses a single Expired timer alert without affecting other alerts or auto-completing any task. */
export function dismissTimerAlert(
  state: TimerEngineState,
  timerId: string,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  const timer = state.timers[timerId];
  if (!timer || timer.status !== 'Expired') {
    return state;
  }
  const nextAnchors = { ...state.anchors };
  delete nextAnchors[timerId];
  return {
    timers: {
      ...state.timers,
      [timerId]: {
        ...timer,
        remainingSeconds: 0,
        status: 'Dismissed',
        lastSavedAt: clock.wallNowIso(),
      },
    },
    anchors: nextAnchors,
  };
}

/** Returns all currently unacknowledged Expired timers in deterministic order. */
export function getExpiredTimers(
  timers: Readonly<Record<string, TimerStateRecord>>,
): TimerStateRecord[] {
  return Object.values(timers)
    .filter((timer) => timer.status === 'Expired')
    .sort(
      (a, b) => a.lastSavedAt.localeCompare(b.lastSavedAt) || a.timerId.localeCompare(b.timerId),
    );
}

/** Returns true if at least one timer is actively counting down. */
export function hasRunningTimers(timers: Readonly<Record<string, TimerStateRecord>>): boolean {
  return Object.values(timers).some((timer) => timer.status === 'Running');
}

/** Formats seconds cleanly as MM:SS or HH:MM:SS. */
export function formatTimerDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/* ============================================================================
 * UX-D3 + D13: Independent Monotonic Per-Task Stopwatch Engine
 *
 * Uses strictly `performance.now()` (via TimerClock.monotonicNowMs) for elapsed
 * deltas, NEVER wall-clock `Date.now()`. After hard crash/reload, every running
 * stopwatch recovers in Paused state at its last persisted `stopwatchElapsedSeconds`.
 * ============================================================================ */

export interface RuntimeStopwatchAnchor {
  readonly taskId: string;
  readonly anchorMonotonicMs: number;
  readonly anchorElapsedMs: number;
}

export interface StopwatchEngineState {
  readonly anchors: Readonly<Record<string, RuntimeStopwatchAnchor>>;
}

export function createEmptyStopwatchEngineState(): StopwatchEngineState {
  return { anchors: {} };
}

/**
 * D13 crash/reload recovery for task stopwatches:
 * Resets `stopwatchRunning` to `false` on every task and clears runtime anchors while
 * preserving exact persisted `stopwatchElapsedSeconds` (zero wall-clock Date.now() delta).
 */
export function recoverStopwatchesAfterReload(
  persistedTaskStates: Readonly<Record<string, TaskStateRecord>>,
): {
  taskStates: Record<string, TaskStateRecord>;
  stopwatchState: StopwatchEngineState;
} {
  const nextStates: Record<string, TaskStateRecord> = {};
  for (const [taskId, state] of Object.entries(persistedTaskStates)) {
    nextStates[taskId] = {
      ...state,
      stopwatchElapsedSeconds: Math.max(0, Math.floor(state.stopwatchElapsedSeconds ?? 0)),
      stopwatchRunning: false,
    };
  }
  return {
    taskStates: nextStates,
    stopwatchState: createEmptyStopwatchEngineState(),
  };
}

/** Starts (or re-anchors) the monotonic stopwatch for a single stopwatch-eligible task. */
export function startTaskStopwatch(
  stopwatchState: StopwatchEngineState,
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  clock: TimerClock = defaultTimerClock,
): {
  stopwatchState: StopwatchEngineState;
  taskStates: Record<string, TaskStateRecord>;
} {
  const state = taskStates[taskId];
  if (!state) {
    return { stopwatchState, taskStates: { ...taskStates } };
  }
  const baseElapsedSec = Math.max(0, Math.floor(state.stopwatchElapsedSeconds ?? 0));
  const nowMono = clock.monotonicNowMs();

  return {
    stopwatchState: {
      anchors: {
        ...stopwatchState.anchors,
        [taskId]: {
          taskId,
          anchorMonotonicMs: nowMono,
          anchorElapsedMs: baseElapsedSec * 1000,
        },
      },
    },
    taskStates: {
      ...taskStates,
      [taskId]: {
        ...state,
        stopwatchElapsedSeconds: baseElapsedSec,
        stopwatchRunning: true,
      },
    },
  };
}

/** Advances all running task stopwatches independently using monotonic elapsed time. */
export function tickTaskStopwatches(
  stopwatchState: StopwatchEngineState,
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  clock: TimerClock = defaultTimerClock,
): {
  stopwatchState: StopwatchEngineState;
  taskStates: Record<string, TaskStateRecord>;
  changed: boolean;
} {
  let changed = false;
  const nextTaskStates: Record<string, TaskStateRecord> = { ...taskStates };
  const nextAnchors: Record<string, RuntimeStopwatchAnchor> = { ...stopwatchState.anchors };
  const nowMono = clock.monotonicNowMs();

  for (const [taskId, state] of Object.entries(taskStates)) {
    if (!state.stopwatchRunning || state.status !== 'Active') {
      if (nextAnchors[taskId]) {
        delete nextAnchors[taskId];
        changed = true;
      }
      continue;
    }

    const anchor = stopwatchState.anchors[taskId];
    if (!anchor) {
      const baseSec = Math.max(0, Math.floor(state.stopwatchElapsedSeconds ?? 0));
      nextAnchors[taskId] = {
        taskId,
        anchorMonotonicMs: nowMono,
        anchorElapsedMs: baseSec * 1000,
      };
      changed = true;
      continue;
    }

    const elapsedMs = anchor.anchorElapsedMs + Math.max(0, nowMono - anchor.anchorMonotonicMs);
    const nextSeconds = Math.floor(elapsedMs / 1000);
    if (nextSeconds !== (state.stopwatchElapsedSeconds ?? 0)) {
      nextTaskStates[taskId] = {
        ...state,
        stopwatchElapsedSeconds: nextSeconds,
      };
      changed = true;
    }
  }

  if (!changed) {
    return {
      stopwatchState,
      taskStates: taskStates as Record<string, TaskStateRecord>,
      changed: false,
    };
  }

  return {
    stopwatchState: { anchors: nextAnchors },
    taskStates: nextTaskStates,
    changed: true,
  };
}

/** Pauses a single task's stopwatch, freezing its exact monotonic elapsed seconds. */
export function pauseTaskStopwatch(
  stopwatchState: StopwatchEngineState,
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  clock: TimerClock = defaultTimerClock,
): {
  stopwatchState: StopwatchEngineState;
  taskStates: Record<string, TaskStateRecord>;
} {
  const state = taskStates[taskId];
  const nextAnchors = { ...stopwatchState.anchors };
  const anchor = nextAnchors[taskId];
  delete nextAnchors[taskId];

  if (!state) {
    return {
      stopwatchState: { anchors: nextAnchors },
      taskStates: { ...taskStates },
    };
  }

  let nextSeconds = Math.max(0, Math.floor(state.stopwatchElapsedSeconds ?? 0));
  if (state.stopwatchRunning && anchor) {
    const elapsedMs =
      anchor.anchorElapsedMs + Math.max(0, clock.monotonicNowMs() - anchor.anchorMonotonicMs);
    nextSeconds = Math.floor(elapsedMs / 1000);
  }

  return {
    stopwatchState: { anchors: nextAnchors },
    taskStates: {
      ...taskStates,
      [taskId]: {
        ...state,
        stopwatchElapsedSeconds: nextSeconds,
        stopwatchRunning: false,
      },
    },
  };
}

/** Pauses all running task stopwatches atomically (Pause Session, Exit & Save, Take Over). */
export function pauseAllTaskStopwatches(
  stopwatchState: StopwatchEngineState,
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  clock: TimerClock = defaultTimerClock,
): {
  stopwatchState: StopwatchEngineState;
  taskStates: Record<string, TaskStateRecord>;
} {
  let nextSw = stopwatchState;
  let nextStates: Record<string, TaskStateRecord> = { ...taskStates };

  for (const [taskId, state] of Object.entries(taskStates)) {
    if (state.stopwatchRunning || nextSw.anchors[taskId]) {
      const res = pauseTaskStopwatch(nextSw, nextStates, taskId, clock);
      nextSw = res.stopwatchState;
      nextStates = res.taskStates;
    }
  }
  return { stopwatchState: nextSw, taskStates: nextStates };
}

/**
 * Resumes monotonic stopwatches for every `Active` stopwatch-eligible task when
 * resuming a paused cooking session (UX-D3).
 */
export function resumeActiveTaskStopwatches(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  clock: TimerClock = defaultTimerClock,
): {
  stopwatchState: StopwatchEngineState;
  taskStates: Record<string, TaskStateRecord>;
} {
  let nextSw = createEmptyStopwatchEngineState();
  let nextStates: Record<string, TaskStateRecord> = { ...taskStates };

  for (const task of tasks) {
    const state = nextStates[task.taskId];
    if (state && state.status === 'Active' && isTaskStopwatchEligible(task)) {
      const res = startTaskStopwatch(nextSw, nextStates, task.taskId, clock);
      nextSw = res.stopwatchState;
      nextStates = res.taskStates;
    }
  }
  return { stopwatchState: nextSw, taskStates: nextStates };
}

/** Returns true if at least one task stopwatch is actively running. */
export function hasRunningTaskStopwatches(
  taskStates: Readonly<Record<string, TaskStateRecord>>,
): boolean {
  return Object.values(taskStates).some(
    (s) => s.status === 'Active' && Boolean(s.stopwatchRunning),
  );
}
