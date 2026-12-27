import { Clock } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import type { SnapshotStep, TimerStateRecord } from '@/database/types';
import { formatTimerDuration, getTimerDisplayLabel } from '@/services/cooking';

export interface RunningTimerFinishStepDialogProps {
  readonly isOpen: boolean;
  readonly stepOrder: number | null;
  readonly steps: readonly SnapshotStep[];
  readonly runningTimers: readonly TimerStateRecord[];
  readonly onCancel: () => void;
  readonly onConfirmFinishStep: () => void;
}

/**
 * Confirmation dialog shown when the user clicks Finish Step while a timer belonging to that
 * specific step is still actively running. Confirming completes the step and removes only its
 * running timer(s), leaving timers for all other steps untouched.
 */
export function RunningTimerFinishStepDialog({
  isOpen,
  stepOrder,
  steps,
  runningTimers,
  onCancel,
  onConfirmFinishStep,
}: RunningTimerFinishStepDialogProps) {
  const stepLabel = stepOrder !== null ? `Step ${stepOrder}` : 'this step';
  const title =
    stepOrder !== null
      ? `Timer still running for Step ${stepOrder}`
      : 'Timer still running for this step';

  const firstTimer = runningTimers[0];
  const description =
    runningTimers.length === 1 && firstTimer
      ? `The timer for ${stepLabel} still has ${formatTimerDuration(firstTimer.remainingSeconds)} remaining. Confirming will mark ${stepLabel} complete and cancel its timer. Timers for other steps will keep running.`
      : `${runningTimers.length} timers for ${stepLabel} are still running. Confirming will mark ${stepLabel} complete and cancel only those timers. Timers for other steps will keep running.`;

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onCancel}
      onConfirm={onConfirmFinishStep}
      title={title}
      description={description}
      tone="caution"
      cancelLabel="Cancel"
      confirmLabel="Finish Step"
    >
      {runningTimers.length > 0 && (
        <ul
          aria-label="Running timers for this step"
          data-testid="running-timer-finish-list"
          className="space-y-2"
        >
          {runningTimers.map((timer) => (
            <li
              key={timer.timerId}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] px-3.5 py-2.5 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--color-text-primary)]">
                <Clock
                  className="h-4 w-4 shrink-0 text-[var(--color-status-warning-hover)]"
                  aria-hidden="true"
                />
                <span className="truncate">{getTimerDisplayLabel(timer, steps)}</span>
              </span>
              <span
                data-testid={`running-timer-confirm-remaining-${timer.timerId}`}
                className="shrink-0 font-mono text-sm font-semibold text-[var(--color-status-warning-hover)] tabular-nums"
              >
                {formatTimerDuration(timer.remainingSeconds)} left
              </span>
            </li>
          ))}
        </ul>
      )}
    </ConfirmDialog>
  );
}
