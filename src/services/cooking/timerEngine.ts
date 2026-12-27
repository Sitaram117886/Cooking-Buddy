import { generateRecordId } from '@/database/db';
import type { IsoTimestamp, SnapshotStep, TimerStateRecord } from '@/database/types';

export const MAX_TIMER_DURATION_SECONDS = 24 * 60 * 60; // 24 hours
export const DEFAULT_TIMER_MINUTES = 5;
export const TIMER_PRESET_MINUTES = [5, 10, 15, 20, 30, 45] as const;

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
 * Creates a manual countdown timer strictly linked to its originating recipe instruction (`stepId`,
 * stored in `TimerStateRecord.taskId` for Dexie v1 compatibility). Zero standalone timers.
 */
export function createTaskTimer(
  state: TimerEngineState,
  params: {
    taskId: string;
    durationSeconds: number;
    label?: string;
    timerId?: string;
    autoStart?: boolean;
  },
  validStepIds: ReadonlySet<string>,
  clock: TimerClock = defaultTimerClock,
): { state: TimerEngineState; timer: TimerStateRecord } {
  if (!params.taskId || !validStepIds.has(params.taskId)) {
    throw new Error(
      `Timer must be linked to a valid recipe instruction stepId (received "${params.taskId}"). Standalone timers are not supported.`,
    );
  }
  const duration = Math.round(params.durationSeconds);
  if (!Number.isInteger(duration) || duration <= 0 || duration > MAX_TIMER_DURATION_SECONDS) {
    throw new Error(
      `Timer duration must be between 1 and ${MAX_TIMER_DURATION_SECONDS} seconds (received ${params.durationSeconds}).`,
    );
  }

  const trimmedLabel = params.label?.trim().slice(0, 80);
  const timerId = params.timerId ?? generateRecordId('tmr');
  const nowIso = clock.wallNowIso();
  const baseTimer: TimerStateRecord = {
    timerId,
    taskId: params.taskId,
    ...(trimmedLabel ? { label: trimmedLabel } : {}),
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

/** Semantic alias for instruction-driven Cooking Studio callers. */
export const createStepTimer = createTaskTimer;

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
 * Resolves all remaining non-dismissed timers when the user explicitly confirms Finish Cooking
 * on the entire recipe, ensuring no background alerts or running countdowns leak past completion.
 */
export function resolveAllTimersOnSessionFinish(
  state: TimerEngineState,
  clock: TimerClock = defaultTimerClock,
): TimerEngineState {
  let changed = false;
  const nextTimers: Record<string, TimerStateRecord> = { ...state.timers };
  const nowIso = clock.wallNowIso();

  for (const [timerId, timer] of Object.entries(state.timers)) {
    if (timer.status !== 'Dismissed' || timer.remainingSeconds > 0) {
      nextTimers[timerId] = {
        ...timer,
        remainingSeconds: 0,
        status: 'Dismissed',
        lastSavedAt: nowIso,
      };
      changed = true;
    }
  }

  if (!changed && Object.keys(state.anchors).length === 0) {
    return state;
  }

  return {
    timers: nextTimers,
    anchors: {},
  };
}

/** Returns true if any timer linked to `stepId` is currently in `Expired` status. */
export function hasExpiredTimerForTask(
  timers: Readonly<Record<string, TimerStateRecord>>,
  stepId: string,
): boolean {
  return Object.values(timers).some(
    (timer) => timer.taskId === stepId && timer.status === 'Expired',
  );
}

/** Returns all currently `Running` timers linked to `stepId`, sorted by shortest remaining first. */
export function getRunningTimersForStep(
  timers: Readonly<Record<string, TimerStateRecord>>,
  stepId: string,
): TimerStateRecord[] {
  return Object.values(timers)
    .filter((timer) => timer.taskId === stepId && timer.status === 'Running')
    .sort((a, b) => {
      if (a.remainingSeconds !== b.remainingSeconds) {
        return a.remainingSeconds - b.remainingSeconds;
      }
      return a.lastSavedAt.localeCompare(b.lastSavedAt) || a.timerId.localeCompare(b.timerId);
    });
}

/** Returns all visible (non-dismissed) timers linked to `stepId` in deterministic priority order. */
export function getVisibleTimersForStep(
  timers: Readonly<Record<string, TimerStateRecord>>,
  stepId: string,
): TimerStateRecord[] {
  return getVisibleTimersSorted(timers).filter((timer) => timer.taskId === stepId);
}

/** Returns true if any timer linked to `stepId` is currently `Running`, `Paused`, or `Expired`. */
export function hasActiveTimerForStep(
  timers: Readonly<Record<string, TimerStateRecord>>,
  stepId: string,
): boolean {
  return Object.values(timers).some(
    (timer) =>
      timer.taskId === stepId &&
      (timer.status === 'Running' || timer.status === 'Paused' || timer.status === 'Expired'),
  );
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

/**
 * Permanently removes ONLY `Running` timers linked to `stepId`, preserving every timer belonging
 * to other steps as well as non-running timers.
 */
export function cancelRunningTimersForStep(
  state: TimerEngineState,
  stepId: string,
): TimerEngineState {
  let changed = false;
  const nextTimers: Record<string, TimerStateRecord> = {};
  const nextAnchors: Record<string, RuntimeTimerAnchor> = { ...state.anchors };

  for (const [timerId, timer] of Object.entries(state.timers)) {
    if (timer.taskId === stepId && timer.status === 'Running') {
      delete nextAnchors[timerId];
      changed = true;
    } else {
      nextTimers[timerId] = timer;
    }
  }

  if (!changed) {
    return state;
  }

  return { timers: nextTimers, anchors: nextAnchors };
}

/** Removes a timer permanently from active timer states when cancelled by the user. */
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

/** Snoozes a single Expired timer independently without affecting any other timer (Blueprint §8.3, D10). */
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

/** Acknowledges/dismisses a single Expired timer alert without completing any instruction or recipe. */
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

/**
 * Returns all visible (non-dismissed) user-created timers sorted deterministically:
 * Expired pinned first, then Running (shortest remaining first), then Paused / Idle.
 */
export function getVisibleTimersSorted(
  timers: Readonly<Record<string, TimerStateRecord>>,
): TimerStateRecord[] {
  const rank = (status: TimerStateRecord['status']): number => {
    switch (status) {
      case 'Expired':
        return 0;
      case 'Running':
        return 1;
      case 'Paused':
        return 2;
      case 'Idle':
        return 3;
      case 'Dismissed':
        return 4;
    }
  };

  return Object.values(timers)
    .filter((timer) => timer.status !== 'Dismissed')
    .sort((a, b) => {
      const rankDiff = rank(a.status) - rank(b.status);
      if (rankDiff !== 0) return rankDiff;
      if (a.status === 'Running' && b.status === 'Running') {
        if (a.remainingSeconds !== b.remainingSeconds) {
          return a.remainingSeconds - b.remainingSeconds;
        }
      }
      return a.lastSavedAt.localeCompare(b.lastSavedAt) || a.timerId.localeCompare(b.timerId);
    });
}

/** Returns a readable timer display name, preferring user-entered label or falling back to `"Step N Timer"`. */
export function getTimerDisplayLabel(
  timer: TimerStateRecord,
  steps: readonly SnapshotStep[],
): string {
  const trimmed = timer.label?.trim();
  if (trimmed) {
    return trimmed;
  }
  const step = steps.find((s) => s.stepId === timer.taskId);
  return step ? `Step ${step.order} Timer` : 'Cooking Timer';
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
