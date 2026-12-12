import { ConfirmDialog } from '@/components/ui';

/** Exact verbatim Blueprint §8.2 warning text for skipping a cooking task. */
export const SKIP_TASK_WARNING_TEXT =
  'Are you sure you want to skip this task? This step might be needed for the recipe.';

export interface SkipTaskDialogProps {
  readonly isOpen: boolean;
  readonly taskOrder: number | null;
  readonly onClose: () => void;
  readonly onConfirmSkip: () => void;
}

export function SkipTaskDialog({ isOpen, taskOrder, onClose, onConfirmSkip }: SkipTaskDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirmSkip}
      title={taskOrder !== null ? `Skip Task ${taskOrder}?` : 'Skip this task?'}
      description={SKIP_TASK_WARNING_TEXT}
      tone="caution"
      confirmLabel="Skip Task"
      cancelLabel="Keep Task"
    />
  );
}
