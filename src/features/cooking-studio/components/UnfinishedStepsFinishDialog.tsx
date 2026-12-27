import { AlertTriangle, Clock } from 'lucide-react';
import { Button, Dialog } from '@/components/ui';
import type { SnapshotStep, SnapshotTask, TimerStateRecord } from '@/database/types';
import {
  formatTimerDuration,
  getStepDisplayTitle,
  getVisibleTimersForStep,
} from '@/services/cooking';

export const UNFINISHED_STEPS_DIALOG_TITLE = 'Unfinished steps remaining';

export interface UnfinishedStepsFinishDialogProps {
  readonly isOpen: boolean;
  readonly finalStepOrder: number | null;
  readonly incompleteSteps: readonly SnapshotStep[];
  readonly tasks?: readonly SnapshotTask[];
  readonly timerStates: Readonly<Record<string, TimerStateRecord>>;
  readonly totalActiveTimersCount: number;
  readonly isCompleting: boolean;
  readonly onDismiss: () => void;
  readonly onReviewRemaining: () => void;
  readonly onJumpToStep: (stepId: string) => void;
  readonly onConfirmFinishAnyway: () => void;
}

/**
 * Confirmation dialog shown when the user attempts to finish the final step of a recipe while one
 * or more earlier steps remain incomplete. Prevents silently jumping back to unfinished steps or
 * ending the session without explicit confirmation.
 */
export function UnfinishedStepsFinishDialog({
  isOpen,
  finalStepOrder,
  incompleteSteps,
  tasks,
  timerStates,
  totalActiveTimersCount,
  isCompleting,
  onDismiss,
  onReviewRemaining,
  onJumpToStep,
  onConfirmFinishAnyway,
}: UnfinishedStepsFinishDialogProps) {
  const count = incompleteSteps.length;
  const finalStepLabel = finalStepOrder !== null ? `Step ${finalStepOrder}` : 'the final step';
  const description =
    count === 1
      ? `1 earlier step is still incomplete before finishing ${finalStepLabel}. Review the remaining step or confirm that you want to finish cooking anyway.`
      : `${count} earlier steps are still incomplete before finishing ${finalStepLabel}. Review the remaining steps or confirm that you want to finish cooking anyway.`;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => {
        if (!isCompleting) {
          onDismiss();
        }
      }}
      title={UNFINISHED_STEPS_DIALOG_TITLE}
      description={description}
      size="md"
      closeOnBackdropClick={!isCompleting}
      closeOnEscape={!isCompleting}
      showCloseButton={!isCompleting}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isCompleting}
            onClick={onReviewRemaining}
          >
            Review remaining steps
          </Button>
          <Button
            type="button"
            variant="caution"
            size="md"
            isLoading={isCompleting}
            onClick={onConfirmFinishAnyway}
          >
            Finish cooking anyway
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <ul
          aria-label="Remaining incomplete steps"
          data-testid="unfinished-steps-list"
          className="space-y-2"
        >
          {incompleteSteps.map((step) => {
            const stepTitle = getStepDisplayTitle(step, tasks);
            const stepTimers = getVisibleTimersForStep(timerStates, step.stepId);
            const primaryTimer = stepTimers[0];

            return (
              <li key={step.stepId}>
                <button
                  type="button"
                  disabled={isCompleting}
                  data-testid={`unfinished-step-item-${step.order}`}
                  onClick={() => onJumpToStep(step.stepId)}
                  className="flex min-h-11 w-full cursor-pointer items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--cb-beige-100)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-xs font-semibold tracking-wide text-[var(--color-accent-primary-hover)] uppercase">
                      Step {step.order}
                    </span>
                    <span className="block text-sm text-[var(--color-text-primary)]">
                      {stepTitle}
                    </span>
                  </span>

                  {primaryTimer && (
                    <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--color-status-warning-hover)] tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {primaryTimer.status === 'Expired'
                        ? 'Timer finished'
                        : primaryTimer.status === 'Paused'
                          ? `Paused · ${formatTimerDuration(primaryTimer.remainingSeconds)}`
                          : formatTimerDuration(primaryTimer.remainingSeconds)}
                      {stepTimers.length > 1 ? ` +${stepTimers.length - 1}` : ''}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {totalActiveTimersCount > 0 && (
          <p
            data-testid="unfinished-steps-timers-warning"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-status-warning-hover)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {totalActiveTimersCount} active {totalActiveTimersCount === 1 ? 'timer' : 'timers'}{' '}
              will be stopped if you choose <strong>Finish cooking anyway</strong>.
            </span>
          </p>
        )}
      </div>
    </Dialog>
  );
}
