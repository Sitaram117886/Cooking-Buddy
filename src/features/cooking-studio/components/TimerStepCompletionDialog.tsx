import { ConfirmDialog } from '@/components/ui';

export const TIMER_STEP_COMPLETION_TITLE = 'Did you complete this step?';

export interface TimerStepCompletionDialogProps {
  readonly isOpen: boolean;
  readonly stepOrder: number | null;
  readonly timerLabel: string | null;
  readonly onNotYet: () => void;
  readonly onConfirmComplete: () => void;
}

/**
 * Confirmation shown after explicitly dismissing an expired manual timer whose originating
 * instruction is still pending. Uses the existing ConfirmDialog & never auto-completes a step.
 */
export function TimerStepCompletionDialog({
  isOpen,
  stepOrder,
  timerLabel,
  onNotYet,
  onConfirmComplete,
}: TimerStepCompletionDialogProps) {
  const stepLabel = stepOrder !== null ? `Step ${stepOrder}` : 'this step';
  const timerContext = timerLabel ? ` (${timerLabel})` : '';
  const description = `Your timer for ${stepLabel}${timerContext} was dismissed. Mark ${stepLabel} as completed? Other active timers will keep running unaffected.`;

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onNotYet}
      onConfirm={onConfirmComplete}
      title={TIMER_STEP_COMPLETION_TITLE}
      description={description}
      tone="positive"
      cancelLabel="Not Yet"
      confirmLabel="Yes, Complete"
    />
  );
}
