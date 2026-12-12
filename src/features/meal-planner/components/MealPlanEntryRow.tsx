import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Minus,
  Plus,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Surface } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import type { AllergyPreferenceRecord, CustomMealRecord, MealPlanEntryRecord } from '@/database';
import { evaluateCardAllergy } from '@/services/allergy';
import type { CatalogueRecipeSummary } from '@/types/catalogue';

export interface MealPlanEntryRowProps {
  readonly entry: MealPlanEntryRecord;
  readonly index: number;
  readonly totalInSlot: number;
  readonly recipe: CatalogueRecipeSummary | undefined;
  readonly customMeal: CustomMealRecord | undefined;
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly allergenNameMap: ReadonlyMap<string, string> | undefined;
  readonly onUpdateServings: (entry: MealPlanEntryRecord, nextServings: number) => void;
  readonly onMoveUp: () => void;
  readonly onMoveDown: () => void;
  readonly onRemove: (entry: MealPlanEntryRecord, label: string) => void;
}

/**
 * Single planned meal row inside a Meal Planner slot (Blueprint §5.6, §13.1):
 * - Supports official recipes (linking with ?servings=N), reusable custom meals,
 *   and unavailable catalogue recipes cleanly.
 * - Independent servings adjustment (1–100), accessible Move Up / Move Down ordering,
 *   and Remove with Undo.
 */
export function MealPlanEntryRow({
  entry,
  index,
  totalInSlot,
  recipe,
  customMeal,
  allergies,
  allergenNameMap,
  onUpdateServings,
  onMoveUp,
  onMoveDown,
  onRemove,
}: MealPlanEntryRowProps) {
  const isOfficialRecipe = entry.recipeId !== null;
  const displayName = isOfficialRecipe
    ? (recipe?.name ?? `Recipe ${entry.recipeId}`)
    : (customMeal?.name ?? 'Custom Meal');

  const servings = entry.servings ?? 1;
  const detailPath =
    entry.recipeId !== null
      ? `${buildRecipeDetailsPath(entry.recipeId)}${entry.servings ? `?servings=${entry.servings}` : ''}`
      : null;

  const allergy =
    recipe !== undefined ? evaluateCardAllergy(recipe, allergies, allergenNameMap) : null;

  return (
    <li data-testid={`meal-entry-${entry.entryId}`}>
      <Surface
        variant="card"
        padding="sm"
        radius="md"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-1">
          {isOfficialRecipe && recipe && detailPath ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={detailPath}
                  className="font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                >
                  {recipe.name}
                </Link>
                {allergy?.status === 'conflict' && (
                  <Badge tone="danger">{allergy.label ?? 'Allergy conflict'}</Badge>
                )}
                {allergy?.status === 'incomplete' && (
                  <Badge tone="warning">{allergy.label ?? 'Allergy info incomplete'}</Badge>
                )}
              </div>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {recipe.cuisineDisplay} · {recipe.difficulty}
                {recipe.totalTimeMins > 0 ? ` · ${recipe.totalTimeMins} min` : ''}
              </p>
            </>
          ) : isOfficialRecipe && entry.recipeId && detailPath ? (
            <div className="flex flex-wrap items-center gap-2">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-[var(--color-status-warning)]"
                aria-hidden="true"
              />
              <Link
                to={detailPath}
                className="text-sm font-semibold text-[var(--color-text-primary)] hover:underline"
              >
                Recipe Unavailable
              </Link>
              <Badge tone="warning">ID: {entry.recipeId}</Badge>
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <UtensilsCrossed
                  className="h-4 w-4 shrink-0 text-[var(--color-accent-primary)]"
                  aria-hidden="true"
                />
                <span className="font-[family-name:var(--font-heading)] text-base font-semibold text-[var(--color-text-primary)]">
                  {displayName}
                </span>
                <Badge tone="neutral">Custom Meal</Badge>
              </div>
              {customMeal?.description && (
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {customMeal.description}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Controls: independent servings + Move Up/Down + Remove */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]"
            role="group"
            aria-label={`Servings for ${displayName}`}
          >
            <button
              type="button"
              disabled={servings <= 1}
              aria-label={`Decrease servings for ${displayName}`}
              onClick={() => onUpdateServings(entry, Math.max(1, servings - 1))}
              className="inline-flex min-h-11 min-w-10 cursor-pointer items-center justify-center rounded-l-[var(--radius-md)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[5.25rem] px-2 text-center text-xs font-semibold text-[var(--color-text-primary)]">
              {servings} {servings === 1 ? 'serving' : 'servings'}
            </span>
            <button
              type="button"
              disabled={servings >= 100}
              aria-label={`Increase servings for ${displayName}`}
              onClick={() => onUpdateServings(entry, Math.min(100, servings + 1))}
              className="inline-flex min-h-11 min-w-10 cursor-pointer items-center justify-center rounded-r-[var(--radius-md)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {totalInSlot > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={index === 0}
                aria-label={`Move ${displayName} up`}
                onClick={onMoveUp}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={index === totalInSlot - 1}
                aria-label={`Move ${displayName} down`}
                onClick={onMoveDown}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label={`Remove ${displayName} from meal plan`}
            onClick={() => onRemove(entry, displayName)}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] text-[var(--color-status-danger)] transition-colors hover:bg-[var(--color-status-danger-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </Surface>
    </li>
  );
}
