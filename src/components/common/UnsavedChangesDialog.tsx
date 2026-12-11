import { ConfirmDialog } from '@/components/ui';

export interface UnsavedChangesDialogProps {
  isOpen: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
  title?: string;
  description?: string;
}

/**
 * Caution confirmation dialog paired with useUnsavedChangesWarning (Blueprint §4.2).
 * Prevents accidental loss of unsaved user edits during in-app navigation.
 */
export function UnsavedChangesDialog({
  isOpen,
  onKeepEditing,
  onDiscard,
  title = 'Leave without saving?',
  description = 'You have unsaved changes. If you leave now, your unsaved edits will be discarded.',
}: UnsavedChangesDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onKeepEditing}
      onConfirm={onDiscard}
      title={title}
      description={description}
      tone="caution"
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
    />
  );
}
