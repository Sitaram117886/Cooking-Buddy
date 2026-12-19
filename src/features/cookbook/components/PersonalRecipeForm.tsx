import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Info, Plus, Trash2 } from 'lucide-react';
import { Button, FormField, Surface } from '@/components/ui';
import { TEXT_LIMITS, type CreatePersonalRecipeInput, type PersonalRecipeRecord } from '@/database';

export const MY_RECIPES_PRIVACY_NOTICE =
  "Your personal recipe stays in My Recipes. It won't appear in Explore, search results, or Cooking Buddy's recipe recommendations.";

interface DraftIngredientRow {
  readonly key: string;
  readonly ingredientRowId?: string;
  readonly name: string;
  readonly quantity: string;
}

interface DraftStepRow {
  readonly key: string;
  readonly stepId?: string;
  readonly text: string;
}

interface DraftSnapshot {
  readonly name: string;
  readonly description: string;
  readonly prepTimeMins: string;
  readonly cookTimeMins: string;
  readonly servings: string;
  readonly ingredients: readonly { name: string; quantity: string }[];
  readonly steps: readonly { text: string }[];
}

export interface PersonalRecipeFormProps {
  readonly mode: 'create' | 'edit';
  readonly initialRecipe?: PersonalRecipeRecord | null;
  readonly isSubmitting: boolean;
  readonly submitError?: string | null;
  readonly onSubmit: (input: CreatePersonalRecipeInput) => Promise<void>;
  readonly onCancel: () => void;
  readonly onDirtyChange?: (isDirty: boolean) => void;
}

let draftRowCounter = 0;
function nextDraftKey(prefix: string): string {
  draftRowCounter += 1;
  return `${prefix}-${draftRowCounter}`;
}

function createInitialIngredients(recipe?: PersonalRecipeRecord | null): DraftIngredientRow[] {
  if (recipe && recipe.ingredients.length > 0) {
    return [...recipe.ingredients]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        key: item.ingredientRowId,
        ingredientRowId: item.ingredientRowId,
        name: item.name,
        quantity: item.quantity ?? '',
      }));
  }
  return [{ key: nextDraftKey('ing'), name: '', quantity: '' }];
}

function createInitialSteps(recipe?: PersonalRecipeRecord | null): DraftStepRow[] {
  if (recipe && recipe.steps.length > 0) {
    return [...recipe.steps]
      .sort((a, b) => a.order - b.order)
      .map((step) => ({
        key: step.stepId,
        stepId: step.stepId,
        text: step.text,
      }));
  }
  return [{ key: nextDraftKey('stp'), text: '' }];
}

function buildBaselineSnapshot(recipe?: PersonalRecipeRecord | null): string {
  const baseline: DraftSnapshot = {
    name: recipe?.name ?? '',
    description: recipe?.description ?? '',
    prepTimeMins: String(recipe?.prepTimeMins ?? 10),
    cookTimeMins: String(recipe?.cookTimeMins ?? 20),
    servings: String(recipe?.servings ?? 2),
    ingredients:
      recipe && recipe.ingredients.length > 0
        ? [...recipe.ingredients]
            .sort((a, b) => a.position - b.position)
            .map((item) => ({ name: item.name, quantity: item.quantity ?? '' }))
        : [{ name: '', quantity: '' }],
    steps:
      recipe && recipe.steps.length > 0
        ? [...recipe.steps].sort((a, b) => a.order - b.order).map((step) => ({ text: step.text }))
        : [{ text: '' }],
  };
  return JSON.stringify(baseline);
}

/**
 * Full-page Create / Edit form for Personal Recipes (MR-D1, MR-D3, MR-D4, MR-D6, MR-D10, MR-D11):
 * - Enforces all per-recipe Zod bounds with clear inline validation.
 * - Supports Add, Edit, Remove, and accessible Move Up / Move Down reordering for both
 *   ingredients and ordered cooking steps (MR-D4).
 * - Uses free-text optional ingredient quantities with explicit no-auto-scale guidance (MR-D6).
 * - Preserves all entered form values when storage or revision errors occur (MR-D10).
 */
export function PersonalRecipeForm({
  mode,
  initialRecipe = null,
  isSubmitting,
  submitError = null,
  onSubmit,
  onCancel,
  onDirtyChange,
}: PersonalRecipeFormProps) {
  const formId = useId();
  const [name, setName] = useState(initialRecipe?.name ?? '');
  const [description, setDescription] = useState(initialRecipe?.description ?? '');
  const [prepTimeMins, setPrepTimeMins] = useState(String(initialRecipe?.prepTimeMins ?? 10));
  const [cookTimeMins, setCookTimeMins] = useState(String(initialRecipe?.cookTimeMins ?? 20));
  const [servings, setServings] = useState(String(initialRecipe?.servings ?? 2));
  const [ingredients, setIngredients] = useState<DraftIngredientRow[]>(() =>
    createInitialIngredients(initialRecipe),
  );
  const [steps, setSteps] = useState<DraftStepRow[]>(() => createInitialSteps(initialRecipe));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const baselineSerialized = useMemo(() => buildBaselineSnapshot(initialRecipe), [initialRecipe]);

  const currentSerialized = useMemo(() => {
    const snap: DraftSnapshot = {
      name,
      description,
      prepTimeMins,
      cookTimeMins,
      servings,
      ingredients: ingredients.map((i) => ({ name: i.name, quantity: i.quantity })),
      steps: steps.map((s) => ({ text: s.text })),
    };
    return JSON.stringify(snap);
  }, [name, description, prepTimeMins, cookTimeMins, servings, ingredients, steps]);

  const isDirty = currentSerialized !== baselineSerialized;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Ingredient list handlers (MR-D4)
  const addIngredientRow = () => {
    if (ingredients.length >= TEXT_LIMITS.maxPersonalRecipeIngredients) return;
    setIngredients((prev) => [...prev, { key: nextDraftKey('ing'), name: '', quantity: '' }]);
    clearFieldError('ingredients');
  };

  const updateIngredientRow = (
    index: number,
    patch: Partial<{ name: string; quantity: string }>,
  ) => {
    setIngredients((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    clearFieldError(`ingredient-name-${index}`);
    clearFieldError(`ingredient-qty-${index}`);
    clearFieldError('ingredients');
  };

  const removeIngredientRow = (index: number) => {
    if (ingredients.length <= 1) return;
    setIngredients((prev) => prev.filter((_, i) => i !== index));
    setFieldErrors({});
  };

  const moveIngredientRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ingredients.length) return;
    setIngredients((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
    setFieldErrors({});
  };

  // Ordered instruction step handlers (MR-D4)
  const addStepRow = () => {
    if (steps.length >= TEXT_LIMITS.maxPersonalRecipeSteps) return;
    setSteps((prev) => [...prev, { key: nextDraftKey('stp'), text: '' }]);
    clearFieldError('steps');
  };

  const updateStepRow = (index: number, text: string) => {
    setSteps((prev) => prev.map((row, i) => (i === index ? { ...row, text } : row)));
    clearFieldError(`step-text-${index}`);
    clearFieldError('steps');
  };

  const removeStepRow = (index: number) => {
    if (steps.length <= 1) return;
    setSteps((prev) => prev.filter((_, i) => i !== index));
    setFieldErrors({});
  };

  const moveStepRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (!moved) return prev;
      next.splice(target, 0, moved);
      return next;
    });
    setFieldErrors({});
  };

  const validateAndBuildInput = (): CreatePersonalRecipeInput | null => {
    const errors: Record<string, string> = {};

    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = 'Recipe name is required.';
    } else if (trimmedName.length > TEXT_LIMITS.personalRecipeName) {
      errors.name = `Recipe name must be at most ${TEXT_LIMITS.personalRecipeName} characters.`;
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > TEXT_LIMITS.personalRecipeDescription) {
      errors.description = `Description must be at most ${TEXT_LIMITS.personalRecipeDescription} characters.`;
    }

    const parsedPrep = Number(prepTimeMins);
    if (
      prepTimeMins.trim() === '' ||
      !Number.isInteger(parsedPrep) ||
      parsedPrep < 0 ||
      parsedPrep > TEXT_LIMITS.maxPersonalRecipeMinutes
    ) {
      errors.prepTimeMins = `Prep time must be a whole number from 0 to ${TEXT_LIMITS.maxPersonalRecipeMinutes} minutes.`;
    }

    const parsedCook = Number(cookTimeMins);
    if (
      cookTimeMins.trim() === '' ||
      !Number.isInteger(parsedCook) ||
      parsedCook < 0 ||
      parsedCook > TEXT_LIMITS.maxPersonalRecipeMinutes
    ) {
      errors.cookTimeMins = `Cook time must be a whole number from 0 to ${TEXT_LIMITS.maxPersonalRecipeMinutes} minutes.`;
    }

    const parsedServings = Number(servings);
    if (
      servings.trim() === '' ||
      !Number.isInteger(parsedServings) ||
      parsedServings < 1 ||
      parsedServings > 100
    ) {
      errors.servings = 'Servings must be a whole number from 1 to 100.';
    }

    if (ingredients.length === 0) {
      errors.ingredients = 'Add at least one ingredient.';
    } else if (ingredients.length > TEXT_LIMITS.maxPersonalRecipeIngredients) {
      errors.ingredients = `At most ${TEXT_LIMITS.maxPersonalRecipeIngredients} ingredients are allowed.`;
    }

    const normalizedIngredients = ingredients.map((row, idx) => {
      const trimmedIngName = row.name.trim();
      const trimmedQty = row.quantity.trim();
      if (!trimmedIngName) {
        errors[`ingredient-name-${idx}`] = `Ingredient ${idx + 1} name is required.`;
      } else if (trimmedIngName.length > TEXT_LIMITS.personalRecipeIngredientName) {
        errors[`ingredient-name-${idx}`] =
          `Ingredient name must be at most ${TEXT_LIMITS.personalRecipeIngredientName} characters.`;
      }
      if (trimmedQty.length > TEXT_LIMITS.personalRecipeIngredientQuantity) {
        errors[`ingredient-qty-${idx}`] =
          `Quantity must be at most ${TEXT_LIMITS.personalRecipeIngredientQuantity} characters.`;
      }
      return {
        ingredientRowId: row.ingredientRowId,
        name: trimmedIngName,
        quantity: trimmedQty.length > 0 ? trimmedQty : null,
      };
    });

    if (steps.length === 0) {
      errors.steps = 'Add at least one cooking instruction.';
    } else if (steps.length > TEXT_LIMITS.maxPersonalRecipeSteps) {
      errors.steps = `At most ${TEXT_LIMITS.maxPersonalRecipeSteps} steps are allowed.`;
    }

    const normalizedSteps = steps.map((row, idx) => {
      const trimmedText = row.text.trim();
      if (!trimmedText) {
        errors[`step-text-${idx}`] = `Step ${idx + 1} instructions are required.`;
      } else if (trimmedText.length > TEXT_LIMITS.personalRecipeStepText) {
        errors[`step-text-${idx}`] =
          `Step ${idx + 1} must be at most ${TEXT_LIMITS.personalRecipeStepText} characters.`;
      }
      return {
        stepId: row.stepId,
        text: trimmedText,
      };
    });

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return null;
    }

    return {
      name: trimmedName,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
      prepTimeMins: parsedPrep,
      cookTimeMins: parsedCook,
      servings: parsedServings,
      ingredients: normalizedIngredients,
      steps: normalizedSteps,
    };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    const payload = validateAndBuildInput();
    if (!payload) return;
    await onSubmit(payload);
  };

  const validationErrorCount = Object.keys(fieldErrors).length;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Mandatory verbatim privacy / boundary clarification */}
      <div
        role="note"
        data-testid="my-recipes-privacy-notice"
        className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-4 py-3 text-sm text-[var(--color-text-secondary)]"
      >
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-primary)]"
          aria-hidden="true"
        />
        <p>{MY_RECIPES_PRIVACY_NOTICE}</p>
      </div>

      {/* Persistent submission error banner (MR-D10: keeps all form input intact) */}
      {submitError && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] px-4 py-3 text-sm text-[var(--color-status-danger-hover)]"
        >
          {submitError}
        </div>
      )}

      {validationErrorCount > 0 && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] px-4 py-3 text-sm text-[var(--color-status-danger-hover)]"
        >
          Please fix the {validationErrorCount}{' '}
          {validationErrorCount === 1 ? 'highlighted field' : 'highlighted fields'} below before
          saving.
        </div>
      )}

      {/* Basic Recipe Details */}
      <Surface variant="card" padding="lg" radius="lg" className="space-y-5">
        <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
          Recipe Details
        </h2>

        <FormField
          id={`${formId}-name`}
          label="Recipe Name"
          required
          type="text"
          value={name}
          maxLength={TEXT_LIMITS.personalRecipeName}
          errorMessage={fieldErrors.name}
          helperText={`${name.trim().length}/${TEXT_LIMITS.personalRecipeName} characters`}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError('name');
          }}
          placeholder="e.g., Amma's Sunday Rasam"
        />

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`${formId}-description`}
            className="text-sm font-medium text-[var(--color-text-primary)]"
          >
            Description (optional)
          </label>
          <textarea
            id={`${formId}-description`}
            rows={3}
            value={description}
            maxLength={TEXT_LIMITS.personalRecipeDescription}
            aria-invalid={Boolean(fieldErrors.description) || undefined}
            aria-describedby={
              [
                fieldErrors.description ? `${formId}-description-error` : null,
                `${formId}-description-helper`,
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
            onChange={(e) => {
              setDescription(e.target.value);
              clearFieldError('description');
            }}
            placeholder="A brief note about this dish, when you like to make it, or serving ideas."
            className={`w-full rounded-[var(--radius-md)] border bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none ${
              fieldErrors.description
                ? 'border-[var(--color-status-danger)]'
                : 'border-[var(--color-border-strong)]'
            }`}
          />
          {fieldErrors.description && (
            <p
              id={`${formId}-description-error`}
              role="alert"
              className="text-sm font-medium text-[var(--color-status-danger)]"
            >
              {fieldErrors.description}
            </p>
          )}
          <p id={`${formId}-description-helper`} className="text-sm text-[var(--color-text-muted)]">
            {description.trim().length}/{TEXT_LIMITS.personalRecipeDescription} characters
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField
            id={`${formId}-prep`}
            label="Prep Time (mins)"
            required
            type="number"
            min={0}
            max={TEXT_LIMITS.maxPersonalRecipeMinutes}
            step={1}
            inputMode="numeric"
            value={prepTimeMins}
            errorMessage={fieldErrors.prepTimeMins}
            onChange={(e) => {
              setPrepTimeMins(e.target.value);
              clearFieldError('prepTimeMins');
            }}
          />

          <FormField
            id={`${formId}-cook`}
            label="Cook Time (mins)"
            required
            type="number"
            min={0}
            max={TEXT_LIMITS.maxPersonalRecipeMinutes}
            step={1}
            inputMode="numeric"
            value={cookTimeMins}
            errorMessage={fieldErrors.cookTimeMins}
            onChange={(e) => {
              setCookTimeMins(e.target.value);
              clearFieldError('cookTimeMins');
            }}
          />

          <FormField
            id={`${formId}-servings`}
            label="Servings"
            required
            type="number"
            min={1}
            max={100}
            step={1}
            inputMode="numeric"
            value={servings}
            errorMessage={fieldErrors.servings}
            onChange={(e) => {
              setServings(e.target.value);
              clearFieldError('servings');
            }}
          />
        </div>
      </Surface>

      {/* Ingredients Section (MR-D4, MR-D6) */}
      <Surface variant="card" padding="lg" radius="lg" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Ingredients ({ingredients.length})
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Quantities are optional free-text (e.g., &ldquo;2 cups&rdquo;, &ldquo;1 tbsp&rdquo;,
              &ldquo;to taste&rdquo;). Personal recipe quantities are displayed as written and do
              not scale automatically.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={addIngredientRow}
            disabled={
              ingredients.length >= TEXT_LIMITS.maxPersonalRecipeIngredients || isSubmitting
            }
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Ingredient
          </Button>
        </div>

        {fieldErrors.ingredients && (
          <p role="alert" className="text-xs font-medium text-[var(--color-status-danger)]">
            {fieldErrors.ingredients}
          </p>
        )}

        <ol className="space-y-3" aria-label="Recipe ingredients">
          {ingredients.map((row, index) => {
            const nameErr = fieldErrors[`ingredient-name-${index}`];
            const qtyErr = fieldErrors[`ingredient-qty-${index}`];
            return (
              <li
                key={row.key}
                data-testid={`ingredient-row-${index}`}
                className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <div className="space-y-1">
                      <label
                        htmlFor={`${formId}-ing-name-${row.key}`}
                        className="block text-xs font-semibold text-[var(--color-text-secondary)]"
                      >
                        Ingredient {index + 1} Name <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id={`${formId}-ing-name-${row.key}`}
                        type="text"
                        value={row.name}
                        maxLength={TEXT_LIMITS.personalRecipeIngredientName}
                        aria-invalid={Boolean(nameErr)}
                        onChange={(e) => updateIngredientRow(index, { name: e.target.value })}
                        placeholder="e.g., Toor dal"
                        className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
                      />
                      {nameErr && (
                        <p className="text-xs font-medium text-[var(--color-status-danger)]">
                          {nameErr}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`${formId}-ing-qty-${row.key}`}
                        className="block text-xs font-semibold text-[var(--color-text-secondary)]"
                      >
                        Quantity (optional)
                      </label>
                      <input
                        id={`${formId}-ing-qty-${row.key}`}
                        type="text"
                        value={row.quantity}
                        maxLength={TEXT_LIMITS.personalRecipeIngredientQuantity}
                        aria-invalid={Boolean(qtyErr)}
                        onChange={(e) => updateIngredientRow(index, { quantity: e.target.value })}
                        placeholder="e.g., 1/2 cup"
                        className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
                      />
                      {qtyErr && (
                        <p className="text-xs font-medium text-[var(--color-status-danger)]">
                          {qtyErr}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 self-end sm:pt-5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Move ingredient ${index + 1} up`}
                      disabled={index === 0 || isSubmitting}
                      onClick={() => moveIngredientRow(index, -1)}
                      className="min-h-11 min-w-11 px-2"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Move ingredient ${index + 1} down`}
                      disabled={index === ingredients.length - 1 || isSubmitting}
                      onClick={() => moveIngredientRow(index, 1)}
                      className="min-h-11 min-w-11 px-2"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ingredient ${index + 1}`}
                      disabled={ingredients.length <= 1 || isSubmitting}
                      onClick={() => removeIngredientRow(index)}
                      className="min-h-11 min-w-11 px-2 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Surface>

      {/* Ordered Cooking Instructions Section (MR-D4) */}
      <Surface variant="card" padding="lg" radius="lg" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Cooking Instructions ({steps.length})
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Add clear step-by-step instructions. Each step becomes a guided instruction inside
              Cooking Studio.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={addStepRow}
            disabled={steps.length >= TEXT_LIMITS.maxPersonalRecipeSteps || isSubmitting}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Step
          </Button>
        </div>

        {fieldErrors.steps && (
          <p role="alert" className="text-xs font-medium text-[var(--color-status-danger)]">
            {fieldErrors.steps}
          </p>
        )}

        <ol className="space-y-3" aria-label="Cooking instructions">
          {steps.map((row, index) => {
            const stepErr = fieldErrors[`step-text-${index}`];
            return (
              <li
                key={row.key}
                data-testid={`step-row-${index}`}
                className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor={`${formId}-step-${row.key}`}
                      className="block text-xs font-semibold text-[var(--color-text-secondary)]"
                    >
                      Step {index + 1} <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id={`${formId}-step-${row.key}`}
                      rows={3}
                      value={row.text}
                      maxLength={TEXT_LIMITS.personalRecipeStepText}
                      aria-invalid={Boolean(stepErr)}
                      onChange={(e) => updateStepRow(index, e.target.value)}
                      placeholder="Describe what to do in this step..."
                      className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
                    />
                    {stepErr && (
                      <p className="text-xs font-medium text-[var(--color-status-danger)]">
                        {stepErr}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1 self-end sm:pt-5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Move step ${index + 1} up`}
                      disabled={index === 0 || isSubmitting}
                      onClick={() => moveStepRow(index, -1)}
                      className="min-h-11 min-w-11 px-2"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Move step ${index + 1} down`}
                      disabled={index === steps.length - 1 || isSubmitting}
                      onClick={() => moveStepRow(index, 1)}
                      className="min-h-11 min-w-11 px-2"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove step ${index + 1}`}
                      disabled={steps.length <= 1 || isSubmitting}
                      onClick={() => removeStepRow(index)}
                      className="min-h-11 min-w-11 px-2 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Surface>

      {/* Form Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--color-border-subtle)] pt-4">
        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={isSubmitting}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="md" isLoading={isSubmitting}>
          {mode === 'create' ? 'Create Recipe' : 'Save Changes'}
        </Button>
      </div>
    </form>
  );
}
