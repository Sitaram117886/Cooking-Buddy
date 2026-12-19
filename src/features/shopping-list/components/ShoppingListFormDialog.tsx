import { useState, type FormEvent } from 'react';
import { UnsavedChangesDialog } from '@/components/common';
import { Button, Dialog, FormField } from '@/components/ui';
import { TEXT_LIMITS, type ShoppingListRecord } from '@/database';
import type { ShoppingListMutationResult } from '../hooks/useShoppingLists';

export interface ShoppingListFormValues {
  readonly name: string;
  readonly description: string | null;
}

export interface ShoppingListFormDialogProps {
  readonly isOpen: boolean;
  readonly mode: 'create' | 'rename';
  readonly initialList?: ShoppingListRecord | null;
  readonly onClose: () => void;
  readonly onSubmit: (
    values: ShoppingListFormValues,
  ) => Promise<ShoppingListMutationResult<ShoppingListRecord>>;
}

/**
 * Shared Create & Rename Shopping List modal (SL-D5, SL-D7):
 * - Required list name (max 100 chars, duplicates allowed).
 * - Optional description (max 300 chars, editable during both Create and Rename).
 */
export function ShoppingListFormDialog({
  isOpen,
  mode,
  initialList,
  onClose,
  onSubmit,
}: ShoppingListFormDialogProps) {
  const initialName = mode === 'rename' ? (initialList?.name ?? '') : '';
  const initialDescription = mode === 'rename' ? (initialList?.description ?? '') : '';

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [nameError, setNameError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  const [syncKey, setSyncKey] = useState('');
  const currentSyncKey = `${isOpen ? 'open' : 'closed'}::${mode}::${initialList?.listId ?? 'new'}::${initialList?.revision ?? 0}`;
  if (currentSyncKey !== syncKey) {
    setSyncKey(currentSyncKey);
    if (isOpen) {
      setName(initialName);
      setDescription(initialDescription);
      setNameError(null);
      setDescriptionError(null);
      setSubmitError(null);
      setShowUnsavedDialog(false);
    }
  }

  const isDirty =
    name.trim() !== initialName.trim() || description.trim() !== initialDescription.trim();

  const handleRequestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowUnsavedDialog(true);
      return;
    }
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    let hasValidationError = false;
    if (trimmedName.length === 0) {
      setNameError('Please enter a name for your shopping list.');
      hasValidationError = true;
    } else if (trimmedName.length > TEXT_LIMITS.shoppingListName) {
      setNameError(`List name must be at most ${TEXT_LIMITS.shoppingListName} characters.`);
      hasValidationError = true;
    } else {
      setNameError(null);
    }

    if (trimmedDesc.length > TEXT_LIMITS.shoppingListDescription) {
      setDescriptionError(
        `Description must be at most ${TEXT_LIMITS.shoppingListDescription} characters.`,
      );
      hasValidationError = true;
    } else {
      setDescriptionError(null);
    }

    if (hasValidationError) return;

    setSubmitError(null);
    setIsSaving(true);
    try {
      const result = await onSubmit({
        name: trimmedName,
        description: trimmedDesc.length > 0 ? trimmedDesc : null,
      });
      if (result.ok) {
        onClose();
      } else {
        setSubmitError(result.error);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const formId = mode === 'create' ? 'create-shopping-list-form' : 'rename-shopping-list-form';

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={handleRequestClose}
        title={mode === 'create' ? 'Create Shopping List' : 'Rename Shopping List'}
        description={
          mode === 'create'
            ? 'Give your shopping list a name and an optional short description.'
            : 'Update the name or optional description for this shopping list.'
        }
        size="sm"
        closeOnBackdropClick={!isSaving}
        closeOnEscape={!isSaving}
        showCloseButton={!isSaving}
      >
        <form id={formId} onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <FormField
            label="List name"
            name="listName"
            required
            value={name}
            maxLength={TEXT_LIMITS.shoppingListName}
            placeholder="e.g., Weekly Groceries"
            errorMessage={nameError ?? undefined}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError(null);
            }}
          />

          <FormField
            label="Description (optional)"
            name="listDescription"
            value={description}
            maxLength={TEXT_LIMITS.shoppingListDescription}
            placeholder="e.g., Produce and pantry staples for this week"
            helperText="Displayed on the overview card instead of the item preview."
            errorMessage={descriptionError ?? undefined}
            onChange={(event) => {
              setDescription(event.target.value);
              if (descriptionError) setDescriptionError(null);
            }}
          />

          {submitError && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/30 bg-[var(--color-status-danger-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-status-danger-hover)]"
            >
              {submitError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={handleRequestClose}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              {mode === 'create' ? 'Create List' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Dialog>

      <UnsavedChangesDialog
        isOpen={showUnsavedDialog}
        onKeepEditing={() => setShowUnsavedDialog(false)}
        onDiscard={() => {
          setShowUnsavedDialog(false);
          onClose();
        }}
      />
    </>
  );
}
