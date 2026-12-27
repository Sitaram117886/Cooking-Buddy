import { useMemo } from 'react';
import type { SnapshotStep, TimerStateRecord } from '@/database/types';
import { formatTimerDuration, getTimerDisplayLabel } from '@/services/cooking';
import { cn } from '@/utils/cn';
import { selectActiveFloatingTimers } from './floatingTimerQueue';

export interface FloatingMobileTimerIndicatorProps {
  readonly timerStates: Readonly<Record<string, TimerStateRecord>>;
  readonly steps: readonly SnapshotStep[];
  readonly onSelectTimer: (timerId: string) => void;
}

const RING_SIZE = 54;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2 - 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Mobile-only (<640px) left-edge floating timer indicators for Cooking Studio (UX-D5; BA-UX-05).
 * - Displays ONLY active/running timers (max 4 visible), sorted by least remaining time first.
 * - Additional running timers remain in a background queue and promote automatically as rankings
 *   change or timers complete, are dismissed, paused, cancelled, or skipped.
 * - No completed-timer indicators, completion history, or completion animations.
 * - Tapping an indicator scrolls directly to its timer card in ActiveTimersPanel without mutating state.
 */
export function FloatingMobileTimerIndicator({
  timerStates,
  steps,
  onSelectTimer,
}: FloatingMobileTimerIndicatorProps) {
  const { visible, queuedCount } = useMemo(
    () => selectActiveFloatingTimers(timerStates),
    [timerStates],
  );

  if (visible.length === 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Active cooking timers quick jump"
      data-testid="floating-mobile-timers"
      data-queued-count={queuedCount}
      className="pointer-events-none fixed bottom-5 left-2.5 z-[var(--z-nav)] flex flex-col items-start gap-2 pb-[env(safe-area-inset-bottom,0px)] sm:hidden"
    >
      {visible.map((timer) => {
        const displayName = getTimerDisplayLabel(timer, steps);
        const formatted = formatTimerDuration(timer.remainingSeconds);
        const ratio = Math.max(
          0,
          Math.min(1, timer.remainingSeconds / Math.max(1, timer.totalDurationSeconds)),
        );
        const dashOffset = RING_CIRCUMFERENCE * (1 - ratio);
        const isLongFormat = formatted.length > 5;

        return (
          <button
            key={timer.timerId}
            type="button"
            data-testid={`floating-timer-indicator-${timer.timerId}`}
            data-timer-id={timer.timerId}
            data-remaining-seconds={timer.remainingSeconds}
            aria-label={`Scroll to ${displayName}, ${formatted} remaining`}
            onClick={() => onSelectTimer(timer.timerId)}
            className="cb-glass-nav pointer-events-auto relative inline-flex h-[54px] w-[54px] cursor-pointer items-center justify-center rounded-full border transition-transform duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] motion-reduce:transition-none"
          >
            <svg
              width={RING_SIZE}
              height={RING_SIZE}
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -rotate-90"
            >
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(14, 165, 233, 0.22)"
                strokeWidth={RING_STROKE}
              />
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="var(--cb-timer-expired-blue)"
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
              />
            </svg>

            <span
              className={cn(
                'relative z-10 font-mono font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums',
                isLongFormat ? 'text-[9px]' : 'text-[11px]',
              )}
            >
              {formatted}
            </span>
          </button>
        );
      })}
    </div>
  );
}
