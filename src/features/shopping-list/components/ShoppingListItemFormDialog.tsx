import { useState, type FormEvent } from 'react';
import { UnsavedChangesDialog } from '@/components/common';
import { Button, Dialog, FormField } from '@/components/ui';
import { TEXT_LIMITS, type ShoppingListItemRecord } from '@/database';
import type { ShoppingListMutationResult } from '../hooks/useShoppingLists';

export interface ShoppingListItemFormValues {
  readonly name: string;
  readonly quantity: string | null;
}

export interface ShoppingListItemFormDialogProps {
  readonly isOpen: boolean;
  readonly mode: 'add' | 'edit';
  readonly initialItem?: ShoppingListItemRecord | null;
  readonly onClose: () => void;
  readonly onSubmit: (
    values: ShoppingListItemFormValues,
  ) => Promise<ShoppingListMutationResult<ShoppingListItemRecord>>;
}

/**
 * Small modal form for adding or editing a Shopping List item (SL-D4, SL-D7):
 * - Required item name (max 120 chars, duplicates allowed).
 * - Optional free-text quantity (max 60 chars, blank allowed).
 */
export function ShoppingListItemFormDialog({
  isOpen,
  mode,
  initialItem,
  onClose,
  onSubmit,
}: ShoppingListItemFormDialogProps) {
  const initialName = mode === 'edit' ? (initialItem?.name ?? '') : '';
  const initialQuantity = mode === 'edit' ? (initialItem?.quantity ?? '') : '';

  const [name, setName] = useState(initialName);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [nameError, setNameError] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  const [syncKey, setSyncKey] = useState('');
  const currentSyncKey = `${isOpen ? 'open' : 'closed'}::${mode}::${initialItem?.itemId ?? 'new'}::${initialItem?.revision ?? 0}`;
  if (currentSyncKey !== syncKey) {
    setSyncKey(currentSyncKey);
    if (isOpen) {
      setName(initialName);
      setQuantity(initialQuantity);
      setNameError(null);
      setQuantityError(null);
      setSubmitError(null);
      setShowUnsavedDialog(false);
    }
  }

  const isDirty = name.trim() !== initialName.trim() || quantity.trim() !== initialQuantity.trim();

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
    const trimmedQty = quantity.trim();

    let hasValidationError = false;
    if (trimmedName.length === 0) {
      setNameError('Please enter an item name.');
      hasValidationError = true;
    } else if (trimmedName.length > TEXT_LIMITS.shoppingListItemName) {
      setNameError(`Item name must be at most ${TEXT_LIMITS.shoppingListItemName} characters.`);
      hasValidationError = true;
    } else {
      setNameError(null);
    }

    if (trimmedQty.length > TEXT_LIMITS.shoppingListItemQuantity) {
      setQuantityError(
        `Quantity must be at most ${TEXT_LIMITS.shoppingListItemQuantity} characters.`,
      );
      hasValidationError = true;
    } else {
      setQuantityError(null);
    }

    if (hasValidationError) return;

    setSubmitError(null);
    setIsSaving(true);
    try {
      const result = await onSubmit({
        name: trimmedName,
        quantity: trimmedQty.length > 0 ? trimmedQty : null,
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

  const formId = mode === 'add' ? 'add-shopping-item-form' : 'edit-shopping-item-form';

  return (
    <>
      <Dialog
        isOpen={isOpen}
        onClose={handleRequestClose}
        title={mode === 'add' ? 'Add item' : 'Edit item'}
        description={
          mode === 'add'
            ? 'Enter the item name and an optional quantity.'
            : 'Update the item name or optional quantity.'
        }
        size="sm"
        closeOnBackdropClick={!isSaving}
        closeOnEscape={!isSaving}
        showCloseButton={!isSaving}
      >
        <form id={formId} onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <FormField
            label="Item name"
            name="itemName"
            required
            value={name}
            maxLength={TEXT_LIMITS.shoppingListItemName}
            placeholder="e.g., Fresh coriander"
            errorMessage={nameError ?? undefined}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError(null);
            }}
          />

          <FormField
            label="Quantity (optional)"
            name="itemQuantity"
            value={quantity}
            maxLength={TEXT_LIMITS.shoppingListItemQuantity}
            placeholder="e.g., 2 bunches, 500 g, 1 dozen"
            helperText="Leave blank if no specific quantity is needed."
            errorMessage={quantityError ?? undefined}
            onChange={(event) => {
              setQuantity(event.target.value);
              if (quantityError) setQuantityError(null);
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
              {mode === 'add' ? 'Add item' : 'Save Changes'}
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
