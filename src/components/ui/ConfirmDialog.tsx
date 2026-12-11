import { useState, type ReactNode } from 'react';
import { Button, type ButtonVariant } from './Button';
import { Dialog } from './Dialog';

export type ConfirmDialogTone = 'destructive' | 'caution' | 'positive';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  tone?: ConfirmDialogTone;
  confirmLabel?: string;
  cancelLabel?: string;
  isConfirming?: boolean;
  /** Blueprint §4.2, §13.2: supports two-step confirmation for high-impact destructive resets. */
  requireSecondConfirmation?: boolean;
  secondConfirmationTitle?: string;
  secondConfirmationDescription?: string;
  secondConfirmLabel?: string;
  children?: ReactNode;
}

const TONE_TO_BUTTON_VARIANT: Record<ConfirmDialogTone, ButtonVariant> = {
  destructive: 'destructive',
  caution: 'caution',
  positive: 'positive',
};

/**
 * Confirmation dialog supporting Blueprint §4.2 semantic tones:
 * red destructive, yellow caution/edit, green positive, and neutral cancel,
 * plus optional two-step confirmation.
 */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  tone = 'caution',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isConfirming = false,
  requireSecondConfirmation = false,
  secondConfirmationTitle = 'Confirm this action again',
  secondConfirmationDescription = 'This action cannot be easily undone. Please confirm one more time to proceed.',
  secondConfirmLabel = 'Yes, proceed permanently',
  children,
}: ConfirmDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setStep(1);
    }
  }

  const effectiveStep: 1 | 2 = isOpen ? step : 1;

  const handleClose = () => {
    if (isConfirming) {
      return;
    }
    setStep(1);
    onClose();
  };

  const handlePrimaryClick = () => {
    if (isConfirming) {
      return;
    }
    if (requireSecondConfirmation && effectiveStep === 1) {
      setStep(2);
      return;
    }
    void onConfirm();
  };

  const activeTitle = effectiveStep === 2 ? secondConfirmationTitle : title;
  const activeDescription = effectiveStep === 2 ? secondConfirmationDescription : description;
  const activeConfirmLabel = effectiveStep === 2 ? secondConfirmLabel : confirmLabel;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      title={activeTitle}
      description={activeDescription}
      size="sm"
      closeOnBackdropClick={!isConfirming}
      closeOnEscape={!isConfirming}
      showCloseButton={!isConfirming}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={isConfirming}>
            {cancelLabel}
          </Button>
          <Button
            variant={TONE_TO_BUTTON_VARIANT[tone]}
            onClick={handlePrimaryClick}
            isLoading={isConfirming}
          >
            {activeConfirmLabel}
          </Button>
        </>
      }
    >
      {effectiveStep === 2 ? (
        <p className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/30 bg-[var(--color-status-danger-soft)] p-3 text-sm text-[var(--color-status-danger-hover)]">
          Step 2 of 2: Final confirmation required before continuing.
        </p>
      ) : (
        (children ?? null)
      )}
    </Dialog>
  );
}
