import type { TimerStateRecord } from '@/database/types';

export const MAX_VISIBLE_FLOATING_TIMERS = 4;

/**
 * Pure selector returning up to 4 active/running timers sorted by least remaining time first.
 * Completed/Expired, Paused, Idle, and Dismissed timers are strictly excluded (UX-D5).
 */
export function selectActiveFloatingTimers(
  timerStates: Readonly<Record<string, TimerStateRecord>>,
): {
  readonly visible: readonly TimerStateRecord[];
  readonly queuedCount: number;
} {
  const runningSorted = Object.values(timerStates)
    .filter((timer) => timer.status === 'Running')
    .sort((a, b) => {
      if (a.remainingSeconds !== b.remainingSeconds) {
        return a.remainingSeconds - b.remainingSeconds;
      }
      return a.lastSavedAt.localeCompare(b.lastSavedAt) || a.timerId.localeCompare(b.timerId);
    });

  return {
    visible: runningSorted.slice(0, MAX_VISIBLE_FLOATING_TIMERS),
    queuedCount: Math.max(0, runningSorted.length - MAX_VISIBLE_FLOATING_TIMERS),
  };
}
