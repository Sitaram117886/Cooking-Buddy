import { useMemo, useState, type FormEvent } from 'react';
import { Check, Plus, UtensilsCrossed } from 'lucide-react';
import { Badge, Button, FormField, ResponsivePanel, SearchInput } from '@/components/ui';
import { TEXT_LIMITS, type CustomMealRecord, type MealPlanDay, type MealSlot } from '@/database';
import { MEAL_SLOT_LABELS, WEEKDAY_LABELS } from '@/services/meal-planner';
import { EMPTY_DISCOVERY_FILTERS, type DiscoverySearchEngine } from '@/services/search';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { AddRecipesToSlotItem, MealPlannerMutationResult } from '../hooks/useMealPlanner';

export interface AddMealPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly day: MealPlanDay;
  readonly mealSlot: MealSlot;
  readonly defaultServings: number;
  readonly engine: DiscoverySearchEngine | null;
  readonly existingRecipeIdsInSlot: ReadonlySet<string>;
  readonly existingCustomMealIdsInSlot: ReadonlySet<string>;
  readonly customMeals: readonly CustomMealRecord[];
  readonly onAddRecipes: (
    day: MealPlanDay,
    mealSlot: MealSlot,
    items: readonly AddRecipesToSlotItem[],
  ) => Promise<{ addedCount: number; skippedDuplicateCount: number; failedCount: number }>;
  readonly onAddCustomMeal: (
    day: MealPlanDay,
    mealSlot: MealSlot,
    customMealId: string,
    servings: number | null,
    mealName?: string,
  ) => Promise<MealPlannerMutationResult<unknown>>;
  readonly onCreateCustomMeal: (
    name: string,
    description?: string | null,
  ) => Promise<MealPlannerMutationResult<CustomMealRecord>>;
}

const MAX_RECIPE_RESULTS = 35;

/**
 * Add Meal drawer for a specific day + meal slot (Blueprint §5.6, D09, S9-D1):
 * - Tab 1: Add a Recipe (local search, single or multi-select, prefilled with global defaultServings,
 *   individually adjustable before adding, duplicate prevention within slot).
 * - Tab 2: Add Custom Meal (reuse existing definition OR create new custom meal and schedule).
 */
export function AddMealPanel({
  isOpen,
  onClose,
  day,
  mealSlot,
  defaultServings,
  engine,
  existingRecipeIdsInSlot,
  existingCustomMealIdsInSlot,
  customMeals,
  onAddRecipes,
  onAddCustomMeal,
  onCreateCustomMeal,
}: AddMealPanelProps) {
  const [mode, setMode] = useState<'recipe' | 'custom'>('recipe');
  const [query, setQuery] = useState('');
  const [selectedServingsByRecipeId, setSelectedServingsByRecipeId] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline custom meal creation state
  const [newMealName, setNewMealName] = useState('');
  const [newMealDesc, setNewMealDesc] = useState('');
  const [customServings, setCustomServings] = useState<number>(defaultServings);
  const [customError, setCustomError] = useState<string | null>(null);

  const [syncKey, setSyncKey] = useState('');
  const nextSyncKey = `${isOpen ? 'open' : 'closed'}::${day}::${mealSlot}::${defaultServings}`;
  if (nextSyncKey !== syncKey) {
    setSyncKey(nextSyncKey);
    if (!isOpen) {
      setMode('recipe');
      setQuery('');
      setSelectedServingsByRecipeId(new Map());
      setNewMealName('');
      setNewMealDesc('');
      setCustomError(null);
      setIsSubmitting(false);
    }
    setCustomServings(defaultServings);
  }

  const searchResults = useMemo<readonly CatalogueRecipeSummary[]>(() => {
    if (!engine) return [];
    const trimmed = query.trim();
    if (!trimmed) return engine.recipes.slice(0, MAX_RECIPE_RESULTS);
    return engine
      .search({ ...EMPTY_DISCOVERY_FILTERS, query: trimmed })
      .recipes.slice(0, MAX_RECIPE_RESULTS);
  }, [engine, query]);

  const toggleRecipeSelection = (recipeId: string) => {
    if (existingRecipeIdsInSlot.has(recipeId) || isSubmitting) return;
    setSelectedServingsByRecipeId((prev) => {
      const next = new Map(prev);
      if (next.has(recipeId)) {
        next.delete(recipeId);
      } else {
        next.set(recipeId, defaultServings);
      }
      return next;
    });
  };

  const updateSelectedServings = (recipeId: string, rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(1, Math.min(100, parsed));
    setSelectedServingsByRecipeId((prev) => {
      const next = new Map(prev);
      next.set(recipeId, clamped);
      return next;
    });
  };

  const handleSubmitRecipes = async () => {
    if (selectedServingsByRecipeId.size === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const items: AddRecipesToSlotItem[] = Array.from(selectedServingsByRecipeId.entries()).map(
        ([recipeId, servings]) => ({ recipeId, servings }),
      );
      await onAddRecipes(day, mealSlot, items);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleScheduleExistingCustomMeal = async (meal: CustomMealRecord) => {
    if (existingCustomMealIdsInSlot.has(meal.customMealId) || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await onAddCustomMeal(
        day,
        mealSlot,
        meal.customMealId,
        customServings,
        meal.name,
      );
      if (res.ok) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAndScheduleCustomMeal = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newMealName.trim();
    if (!trimmed) {
      setCustomError('Please enter a name for this custom meal.');
      return;
    }
    setCustomError(null);
    setIsSubmitting(true);
    try {
      const created = await onCreateCustomMeal(trimmed, newMealDesc.trim() || null);
      if (!created.ok || !created.data) {
        setCustomError(created.error ?? 'Could not create custom meal.');
        return;
      }
      const scheduled = await onAddCustomMeal(
        day,
        mealSlot,
        created.data.customMealId,
        customServings,
        created.data.name,
      );
      if (scheduled.ok) {
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const slotTitle = `${WEEKDAY_LABELS[day]} · ${MEAL_SLOT_LABELS[mealSlot]}`;

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Add Meal — ${slotTitle}`}
      description="Add one or more official catalogue recipes or schedule a reusable custom meal."
      footer={
        mode === 'recipe' ? (
          <>
            <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={selectedServingsByRecipeId.size === 0 || isSubmitting}
              isLoading={isSubmitting}
              onClick={() => {
                void handleSubmitRecipes();
              }}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {selectedServingsByRecipeId.size > 0
                  ? `Add ${selectedServingsByRecipeId.size} ${selectedServingsByRecipeId.size === 1 ? 'Recipe' : 'Recipes'}`
                  : 'Add Selected'}
              </span>
            </Button>
          </>
        ) : (
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {/* Mode switcher: Add a Recipe vs Add Custom Meal */}
        <div
          role="tablist"
          aria-label="Add meal type"
          className="grid grid-cols-2 gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'recipe'}
            onClick={() => setMode('recipe')}
            className={`min-h-11 cursor-pointer rounded-[var(--radius-sm)] px-3 py-2 text-sm font-semibold transition-colors ${
              mode === 'recipe'
                ? 'bg-[var(--color-surface-elevated)] text-[var(--color-accent-primary)] shadow-[var(--shadow-subtle)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Add a Recipe
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'custom'}
            onClick={() => setMode('custom')}
            className={`min-h-11 cursor-pointer rounded-[var(--radius-sm)] px-3 py-2 text-sm font-semibold transition-colors ${
              mode === 'custom'
                ? 'bg-[var(--color-surface-elevated)] text-[var(--color-accent-primary)] shadow-[var(--shadow-subtle)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            Add Custom Meal
          </button>
        </div>

        {mode === 'recipe' ? (
          <div className="space-y-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              label="Search catalogue recipes"
              placeholder="Search by recipe name, ingredient, or cuisine…"
              mobileFocusScroll
            />

            <p className="text-xs text-[var(--color-text-muted)]">
              New recipes default to <strong>{defaultServings}</strong>{' '}
              {defaultServings === 1 ? 'serving' : 'servings'} (from your Cooking Preferences). You
              can customize each recipe&apos;s servings independently.
            </p>

            {!engine ? (
              <p className="text-sm text-[var(--color-text-secondary)]">
                Recipe catalogue is loading…
              </p>
            ) : searchResults.length === 0 ? (
              <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
                No recipes matched &ldquo;{query.trim()}&rdquo;.
              </p>
            ) : (
              <ul className="space-y-2" aria-label="Catalogue recipes to plan">
                {searchResults.map((recipe) => {
                  const alreadyInSlot = existingRecipeIdsInSlot.has(recipe.recipeId);
                  const isSelected = selectedServingsByRecipeId.has(recipe.recipeId);
                  const chosenServings =
                    selectedServingsByRecipeId.get(recipe.recipeId) ?? defaultServings;

                  return (
                    <li
                      key={recipe.recipeId}
                      className={`rounded-[var(--radius-md)] border px-3.5 py-2.5 transition-colors ${
                        alreadyInSlot
                          ? 'border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] opacity-75'
                          : isSelected
                            ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                            : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor={`add-meal-recipe-${recipe.recipeId}`}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                        >
                          <input
                            id={`add-meal-recipe-${recipe.recipeId}`}
                            type="checkbox"
                            checked={alreadyInSlot || isSelected}
                            disabled={alreadyInSlot || isSubmitting}
                            onChange={() => toggleRecipeSelection(recipe.recipeId)}
                            className="h-5 w-5 shrink-0 accent-[var(--color-accent-primary)]"
                          />
                          <span className="min-w-0 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                            {recipe.name}
                            <span className="block truncate text-xs font-normal text-[var(--color-text-secondary)]">
                              {recipe.cuisineDisplay} · {recipe.difficulty}
                              {recipe.totalTimeMins > 0 ? ` · ${recipe.totalTimeMins} min` : ''}
                            </span>
                          </span>
                        </label>

                        {alreadyInSlot ? (
                          <Badge tone="green" className="shrink-0 gap-1">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Planned</span>
                          </Badge>
                        ) : isSelected ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <label
                              htmlFor={`slot-servings-${recipe.recipeId}`}
                              className="text-xs font-medium text-[var(--color-text-secondary)]"
                            >
                              Servings
                            </label>
                            <input
                              id={`slot-servings-${recipe.recipeId}`}
                              type="number"
                              min={1}
                              max={100}
                              value={chosenServings}
                              onChange={(e) =>
                                updateSelectedServings(recipe.recipeId, e.target.value)
                              }
                              className="min-h-10 w-16 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-2 text-center text-sm font-semibold text-[var(--color-text-primary)]"
                            />
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Servings for scheduled custom meal */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-3.5 py-2.5">
              <label
                htmlFor="custom-meal-slot-servings"
                className="text-sm font-medium text-[var(--color-text-primary)]"
              >
                Servings for this slot
              </label>
              <input
                id="custom-meal-slot-servings"
                type="number"
                min={1}
                max={100}
                value={customServings}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(n)) setCustomServings(Math.max(1, Math.min(100, n)));
                }}
                className="min-h-10 w-20 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-2 text-center text-sm font-semibold"
              />
            </div>

            {/* Create new custom meal inline */}
            <form
              onSubmit={(e) => {
                void handleCreateAndScheduleCustomMeal(e);
              }}
              className="space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-4"
              noValidate
            >
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Create &amp; Add New Custom Meal
              </h3>
              <FormField
                id="new-custom-meal-name"
                label="Meal name"
                required
                value={newMealName}
                maxLength={TEXT_LIMITS.customMealName}
                disabled={isSubmitting}
                errorMessage={customError ?? undefined}
                onChange={(e) => {
                  setNewMealName(e.target.value);
                  if (customError) setCustomError(null);
                }}
                placeholder="e.g., Leftover Dal & Rice, Fruit Bowl, Tiffin Lunch"
              />
              <div className="space-y-1">
                <label
                  htmlFor="new-custom-meal-desc"
                  className="block text-sm font-medium text-[var(--color-text-primary)]"
                >
                  Note (optional)
                </label>
                <input
                  id="new-custom-meal-desc"
                  type="text"
                  value={newMealDesc}
                  maxLength={TEXT_LIMITS.customMealDescription}
                  disabled={isSubmitting}
                  onChange={(e) => setNewMealDesc(e.target.value)}
                  placeholder="Optional details…"
                  className="min-h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-sm text-[var(--color-text-primary)]"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create &amp; Schedule Meal</span>
              </Button>
            </form>

            {/* Reuse existing custom meal definitions */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Or Reuse a Saved Custom Meal ({customMeals.length})
              </h3>
              {customMeals.length === 0 ? (
                <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
                  No saved custom meals yet. Create one above and reuse it across any day or meal
                  slot.
                </p>
              ) : (
                <ul className="space-y-2" aria-label="Saved custom meals">
                  {customMeals.map((meal) => {
                    const alreadyInSlot = existingCustomMealIdsInSlot.has(meal.customMealId);
                    return (
                      <li
                        key={meal.customMealId}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                            <UtensilsCrossed
                              className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-primary)]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{meal.name}</span>
                          </p>
                          {meal.description && (
                            <p className="truncate text-xs text-[var(--color-text-secondary)]">
                              {meal.description}
                            </p>
                          )}
                        </div>
                        {alreadyInSlot ? (
                          <Badge tone="green">Planned</Badge>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => {
                              void handleScheduleExistingCustomMeal(meal);
                            }}
                          >
                            Add
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </ResponsivePanel>
  );
}
