import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, FormField, ResponsivePanel } from '@/components/ui';
import { TEXT_LIMITS, type CustomMealRecord } from '@/database';
import type { MealPlannerMutationResult } from '../hooks/useMealPlanner';

export interface CustomMealsManagerPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly customMeals: readonly CustomMealRecord[];
  readonly onCreate: (
    name: string,
    description?: string | null,
  ) => Promise<MealPlannerMutationResult<CustomMealRecord>>;
  readonly onUpdate: (
    customMealId: string,
    expectedRevision: number,
    name: string,
    description?: string | null,
  ) => Promise<MealPlannerMutationResult<CustomMealRecord>>;
  readonly onDelete: (meal: CustomMealRecord) => Promise<MealPlannerMutationResult>;
}

/**
 * Reusable Custom Meals manager drawer (Blueprint §5.6, §9, §13.2, D09):
 * - Create, edit, and soft-delete custom meal definitions.
 * - Deleting a custom meal cascades atomically to its scheduled planner entries with Undo.
 */
export function CustomMealsManagerPanel({
  isOpen,
  onClose,
  customMeals,
  onCreate,
  onUpdate,
  onDelete,
}: CustomMealsManagerPanelProps) {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [editingMeal, setEditingMeal] = useState<CustomMealRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [deletingMeal, setDeletingMeal] = useState<CustomMealRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) {
      setCreateError('Custom meal name is required.');
      return;
    }
    setCreateError(null);
    setIsCreating(true);
    try {
      const res = await onCreate(newName.trim(), newDesc.trim() || null);
      if (res.ok) {
        setNewName('');
        setNewDesc('');
      } else {
        setCreateError(res.error ?? 'Could not create custom meal.');
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingMeal) return;
    if (!editName.trim()) {
      setEditError('Custom meal name is required.');
      return;
    }
    setEditError(null);
    setIsSavingEdit(true);
    try {
      const res = await onUpdate(
        editingMeal.customMealId,
        editingMeal.revision,
        editName.trim(),
        editDesc.trim() || null,
      );
      if (res.ok) {
        setEditingMeal(null);
      } else {
        setEditError(res.error ?? 'Could not update custom meal.');
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMeal) return;
    setIsDeleting(true);
    try {
      await onDelete(deletingMeal);
      setDeletingMeal(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <ResponsivePanel
        isOpen={isOpen}
        onClose={onClose}
        title="Custom Meals"
        description="Reusable custom meal definitions separate from the official recipe catalogue. Clearing your planner preserves these definitions."
      >
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              void handleCreate(e);
            }}
            className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4"
            noValidate
          >
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Add Custom Meal Definition
            </h3>
            <FormField
              id="manager-custom-meal-name"
              label="Meal name"
              required
              value={newName}
              maxLength={TEXT_LIMITS.customMealName}
              disabled={isCreating}
              errorMessage={createError ?? undefined}
              onChange={(e) => {
                setNewName(e.target.value);
                if (createError) setCreateError(null);
              }}
              placeholder="e.g., Fresh Fruit & Yogurt, Eating Out"
            />
            <div className="space-y-1">
              <label
                htmlFor="manager-custom-meal-desc"
                className="block text-sm font-medium text-[var(--color-text-primary)]"
              >
                Description (optional)
              </label>
              <input
                id="manager-custom-meal-desc"
                type="text"
                value={newDesc}
                maxLength={TEXT_LIMITS.customMealDescription}
                disabled={isCreating}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Optional note…"
                className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-sm"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isCreating}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Save Custom Meal</span>
            </Button>
          </form>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Saved Definitions ({customMeals.length})
            </h3>
            {customMeals.length === 0 ? (
              <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
                No custom meals saved yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {customMeals.map((meal) => {
                  const isEditing = editingMeal?.customMealId === meal.customMealId;
                  return (
                    <li
                      key={meal.customMealId}
                      className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3.5"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <FormField
                            id={`edit-cmeal-name-${meal.customMealId}`}
                            label="Meal name"
                            value={editName}
                            maxLength={TEXT_LIMITS.customMealName}
                            disabled={isSavingEdit}
                            errorMessage={editError ?? undefined}
                            onChange={(e) => {
                              setEditName(e.target.value);
                              if (editError) setEditError(null);
                            }}
                          />
                          <div className="space-y-1">
                            <label
                              htmlFor={`edit-cmeal-desc-${meal.customMealId}`}
                              className="block text-sm font-medium text-[var(--color-text-primary)]"
                            >
                              Description (optional)
                            </label>
                            <input
                              id={`edit-cmeal-desc-${meal.customMealId}`}
                              type="text"
                              value={editDesc}
                              maxLength={TEXT_LIMITS.customMealDescription}
                              disabled={isSavingEdit}
                              onChange={(e) => setEditDesc(e.target.value)}
                              className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              isLoading={isSavingEdit}
                              onClick={() => {
                                void handleSaveEdit();
                              }}
                            >
                              Save Changes
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isSavingEdit}
                              onClick={() => setEditingMeal(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                              {meal.name}
                            </p>
                            {meal.description && (
                              <p className="truncate text-xs text-[var(--color-text-secondary)]">
                                {meal.description}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit custom meal ${meal.name}`}
                              onClick={() => {
                                setEditingMeal(meal);
                                setEditName(meal.name);
                                setEditDesc(meal.description ?? '');
                                setEditError(null);
                              }}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete custom meal ${meal.name}`}
                              onClick={() => setDeletingMeal(meal)}
                              className="text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </ResponsivePanel>

      <ConfirmDialog
        isOpen={deletingMeal !== null}
        onClose={() => setDeletingMeal(null)}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={deletingMeal ? `Delete "${deletingMeal.name}"?` : 'Delete custom meal?'}
        description="Deleting this custom meal also removes any scheduled Meal Planner entries using it. Both can be restored together via Undo or Recently Deleted for 30 days."
        confirmLabel="Delete Custom Meal"
      />
    </>
  );
}
