import { AlertCircle, Heart } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common';
import { FavouriteButton, RecipeCard } from '@/components/recipe';
import { Badge, Surface } from '@/components/ui';
import { buildRecipeDetailsPath, ROUTES } from '@/constants/routes';
import type { FavouriteRecord, PersonalRatingRecord } from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';

export interface FavouritesSectionProps {
  readonly favourites: readonly FavouriteRecord[];
  readonly pendingFavouriteIds: ReadonlySet<string>;
  readonly onToggleFavourite: (recipeId: string, recipeName?: string) => Promise<void>;
  readonly ratingByRecipeId: ReadonlyMap<string, PersonalRatingRecord>;
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
}

/**
 * Favourites tab panel inside My Cookbook (Blueprint §5.5; S8-D7):
 * - Compact horizontal rows sorted by `updatedAt` descending.
 * - Independent from collection membership.
 * - Resists unavailable catalogue IDs by preserving personal records cleanly.
 */
export function FavouritesSection({
  favourites,
  pendingFavouriteIds,
  onToggleFavourite,
  ratingByRecipeId,
  recipeById,
}: FavouritesSectionProps) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
          Favourite Recipes ({favourites.length})
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Your saved favourites ordered by most recently favourited. Removing a favourite preserves
          your collections, notes, ratings, and cooking history.
        </p>
      </div>

      {favourites.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-6 w-6" aria-hidden="true" />}
          title="No favourite recipes yet"
          description="Tap the heart on any recipe card or Recipe Details page to save dishes here for quick access."
          action={
            <Link
              to={ROUTES.EXPLORE}
              className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              Explore Recipes
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3" aria-label="Favourite recipes">
          {favourites.map((fav) => {
            const recipe = recipeById.get(fav.recipeId);
            const personalRating = ratingByRecipeId.get(fav.recipeId);
            const detailPath = buildRecipeDetailsPath(fav.recipeId);

            if (!recipe) {
              return (
                <li key={fav.recipeId}>
                  <Surface
                    variant="card"
                    padding="sm"
                    radius="lg"
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--cb-beige-100)] text-[var(--color-text-muted)]"
                        aria-hidden="true"
                      >
                        <AlertCircle className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={detailPath}
                            className="text-base font-semibold text-[var(--color-text-primary)] underline-offset-2 hover:underline"
                          >
                            Recipe Unavailable
                          </Link>
                          <Badge tone="warning">Unavailable in catalogue</Badge>
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          ID: <code>{fav.recipeId}</code> · Your favourite record is preserved
                          locally.
                          {personalRating
                            ? ` · Your rating: ${personalRating.rating}/5 (Private)`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <FavouriteButton
                      recipeName={`Recipe ${fav.recipeId}`}
                      isFavourite
                      isPending={pendingFavouriteIds.has(fav.recipeId)}
                      onToggle={() => {
                        void onToggleFavourite(fav.recipeId, `Recipe ${fav.recipeId}`);
                      }}
                    />
                  </Surface>
                </li>
              );
            }

            return (
              <li key={fav.recipeId}>
                <RecipeCard
                  variant="compact"
                  recipeId={recipe.recipeId}
                  name={recipe.name}
                  cuisineDisplay={recipe.cuisineDisplay}
                  totalTimeMins={recipe.totalTimeMins}
                  difficulty={recipe.difficulty}
                  placeholderKey={recipe.placeholderKey}
                  to={detailPath}
                  metaNote={
                    personalRating ? `Your rating: ${personalRating.rating}/5 (Private)` : undefined
                  }
                  action={
                    <FavouriteButton
                      recipeName={recipe.name}
                      isFavourite
                      isPending={pendingFavouriteIds.has(recipe.recipeId)}
                      onToggle={() => {
                        void onToggleFavourite(recipe.recipeId, recipe.name);
                      }}
                    />
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
