import { ConfirmDialog } from '@/components/ui';

export const SKIP_STEP_WARNING_TEXT =
  'Are you sure you want to skip this step? This step might be needed for the recipe.';

export interface SkipTaskDialogProps {
  readonly isOpen: boolean;
  readonly stepOrder: number | null;
  readonly onClose: () => void;
  readonly onConfirmSkip: () => void;
}

export function SkipTaskDialog({
  isOpen,
  stepOrder,
  onClose,
  onConfirmSkip,
}: SkipTaskDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirmSkip}
      title={stepOrder !== null ? `Skip Step ${stepOrder}?` : 'Skip this step?'}
      description={SKIP_STEP_WARNING_TEXT}
      tone="caution"
      confirmLabel="Skip Step"
      cancelLabel="Keep Step"
    />
  );
}
