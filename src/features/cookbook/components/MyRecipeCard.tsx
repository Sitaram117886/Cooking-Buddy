import { Clock, ListOrdered, Pencil, Play, Trash2, Users, Utensils } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Button, Surface } from '@/components/ui';
import {
  buildCookingStudioPath,
  buildMyRecipeDetailPath,
  buildMyRecipeEditPath,
} from '@/constants/routes';
import type { PersonalRecipeRecord } from '@/database';

export interface MyRecipeCardProps {
  readonly recipe: PersonalRecipeRecord;
  readonly onRequestDelete: (recipe: PersonalRecipeRecord) => void;
}

function formatTotalMins(prep: number, cook: number): string {
  const total = prep + cook;
  if (total < 60) return `${total} min`;
  const hrs = Math.floor(total / 60);
  const rem = total % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

/**
 * Card representing one user-created personal recipe inside My Cookbook -> My Recipes
 * (MR-D1, MR-D3, MR-D5, MR-D7).
 * Intentionally omits images, duplication, Favourites, Collections, Notes, Ratings, and Meal Planner actions.
 */
export function MyRecipeCard({ recipe, onRequestDelete }: MyRecipeCardProps) {
  const detailPath = buildMyRecipeDetailPath(recipe.recipeId);
  const editPath = buildMyRecipeEditPath(recipe.recipeId);
  const cookPath = buildCookingStudioPath(recipe.recipeId, { servings: recipe.servings });

  return (
    <Surface
      variant="card"
      padding="md"
      radius="lg"
      data-testid={`my-recipe-card-${recipe.recipeId}`}
      className="flex h-full flex-col justify-between gap-4 transition-shadow hover:shadow-[var(--shadow-elevated)]"
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            <Link
              to={detailPath}
              className="break-words text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
            >
              {recipe.name}
            </Link>
          </h3>
          <Badge tone="neutral">My Recipe</Badge>
        </div>

        {recipe.description && (
          <p className="line-clamp-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {recipe.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatTotalMins(recipe.prepTimeMins, recipe.cookTimeMins)} total
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
            {recipe.ingredients.length}{' '}
            {recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'}
          </span>
          <span className="inline-flex items-center gap-1">
            <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
            {recipe.steps.length} {recipe.steps.length === 1 ? 'step' : 'steps'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
        <Link
          to={cookPath}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-3.5 py-2 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Start Cooking
        </Link>

        <div className="flex items-center gap-1">
          <Link
            to={editPath}
            aria-label={`Edit ${recipe.name}`}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-[var(--color-text-secondary)] no-underline hover:bg-[var(--cb-beige-100)] hover:text-[var(--color-text-primary)]"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Delete ${recipe.name}`}
            onClick={() => onRequestDelete(recipe)}
            className="min-h-11 gap-1 px-3 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>
    </Surface>
  );
}
