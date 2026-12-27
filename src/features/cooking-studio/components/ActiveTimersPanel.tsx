import { AlarmClock, Bell, Eye, Pause, Play, Timer, Trash2, X } from 'lucide-react';
import { Badge, Button, Surface } from '@/components/ui';
import type { SnapshotStep, TimerStateRecord } from '@/database/types';
import {
  formatTimerDuration,
  getStepExcerpt,
  getTimerDisplayLabel,
  getVisibleTimersSorted,
} from '@/services/cooking';

export interface ActiveTimersPanelProps {
  readonly steps: readonly SnapshotStep[];
  readonly timerStates: Readonly<Record<string, TimerStateRecord>>;
  readonly snoozeDurationSeconds: number;
  readonly isOwner: boolean;
  readonly isSessionActive: boolean;
  readonly onJumpToStep: (stepId: string) => void;
  readonly onPauseTimer: (timerId: string) => void;
  readonly onResumeTimer: (timerId: string) => void;
  readonly onCancelTimer: (timerId: string) => void;
  readonly onSnoozeTimer: (timerId: string) => void;
  readonly onDismissTimer: (timerId: string) => void;
}

/**
 * Repurposed right-hand `1fr` workspace area displaying user-created manual timers:
 * - Returns `null` when zero non-dismissed timers exist (main workspace expands cleanly).
 * - Each timer card stays linked to its originating instruction (`Step N`) with one-tap jump
 *   that never interrupts any running timer.
 * - Multiple timers operate independently; expired timers pin to top with `.cb-task-expired-glow`.
 */
export function ActiveTimersPanel({
  steps,
  timerStates,
  snoozeDurationSeconds,
  isOwner,
  isSessionActive,
  onJumpToStep,
  onPauseTimer,
  onResumeTimer,
  onCancelTimer,
  onSnoozeTimer,
  onDismissTimer,
}: ActiveTimersPanelProps) {
  const visibleTimers = getVisibleTimersSorted(timerStates);
  if (visibleTimers.length === 0) {
    return null;
  }

  const canMutate = isOwner && isSessionActive;
  const expiredCount = visibleTimers.filter((t) => t.status === 'Expired').length;
  const runningCount = visibleTimers.filter((t) => t.status === 'Running').length;
  const snoozeMins = Math.max(1, Math.round(snoozeDurationSeconds / 60));

  return (
    <aside
      id="cooking-active-timers"
      aria-label="Active timers"
      data-testid="active-timers-panel"
      className="cb-studio-panel-enter scroll-mt-20 space-y-3"
    >
      <Surface variant="card" className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Timer className="h-4 w-4 text-[var(--color-accent-highlight)]" aria-hidden="true" />
            <h2 className="font-[family-name:var(--font-heading)] text-base font-bold text-[var(--color-text-primary)]">
              Active Timers
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {expiredCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cb-timer-expired-text)]">
                <AlarmClock className="h-3 w-3" aria-hidden="true" />
                {expiredCount} expired
              </span>
            )}
            {runningCount > 0 && <Badge tone="green">{runningCount} running</Badge>}
          </div>
        </div>

        <ul className="space-y-2.5" aria-label="User-created timers">
          {visibleTimers.map((timer) => {
            const originStep = steps.find((s) => s.stepId === timer.taskId) ?? null;
            const displayName = getTimerDisplayLabel(timer, steps);
            const isExpired = timer.status === 'Expired';
            const isRunning = timer.status === 'Running';
            const isPaused = timer.status === 'Paused';

            return (
              <li
                key={timer.timerId}
                data-testid={`active-timer-card-${timer.timerId}`}
                data-timer-status={timer.status}
                data-timer-expired={isExpired ? 'true' : 'false'}
                className={`cb-studio-panel-enter scroll-mt-20 space-y-2.5 rounded-[var(--radius-md)] border-2 p-3 transition-colors ${
                  isExpired
                    ? 'cb-task-expired-glow'
                    : isRunning
                      ? 'border-[var(--color-status-success)]/50 bg-[var(--cb-cream-100)] shadow-[var(--shadow-subtle)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                      {displayName}
                    </p>
                    {originStep && (
                      <button
                        type="button"
                        onClick={() => onJumpToStep(originStep.stepId)}
                        aria-label={`Jump to Step ${originStep.order}`}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--color-accent-primary-hover)] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                      >
                        <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Step {originStep.order}</span>
                      </button>
                    )}
                    {originStep && !timer.label && (
                      <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                        {getStepExcerpt(originStep, 44)}
                      </p>
                    )}
                  </div>

                  {isExpired ? (
                    <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--cb-timer-expired-blue)] bg-[var(--cb-timer-expired-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cb-timer-expired-text)]">
                      Expired
                    </span>
                  ) : (
                    <Badge tone={isRunning ? 'green' : isPaused ? 'warning' : 'neutral'}>
                      {timer.status}
                    </Badge>
                  )}
                </div>

                {/* Live remaining countdown & original duration */}
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    data-testid={`active-timer-remaining-${timer.timerId}`}
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      isExpired
                        ? 'text-[var(--cb-timer-expired-text)]'
                        : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {formatTimerDuration(timer.remainingSeconds)}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)] tabular-nums">
                    of {formatTimerDuration(timer.totalDurationSeconds)}
                  </span>
                </div>

                {/* Isolated timer lifecycle controls */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border-subtle)]/70 pt-2">
                  {isRunning && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!isOwner}
                      aria-label={`Pause ${displayName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPauseTimer(timer.timerId);
                      }}
                    >
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      Pause
                    </Button>
                  )}

                  {isPaused && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!canMutate}
                      aria-label={`Resume ${displayName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onResumeTimer(timer.timerId);
                      }}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Resume
                    </Button>
                  )}

                  {isExpired && (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={!isOwner}
                        aria-label={`Acknowledge ${displayName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDismissTimer(timer.timerId);
                        }}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        variant="caution"
                        size="sm"
                        disabled={!isOwner}
                        aria-label={`Snooze ${displayName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSnoozeTimer(timer.timerId);
                        }}
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />+{snoozeMins}m
                      </Button>
                    </>
                  )}

                  {!isExpired && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!isOwner}
                      aria-label={`Cancel ${displayName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCancelTimer(timer.timerId);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Surface>
    </aside>
  );
}
