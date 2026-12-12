import { useState } from 'react';
import { AlertCircle, Star } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common';
import { Badge, Button, Dialog, Surface } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import type { PersonalRatingRecord } from '@/database';
import type { DiscoverySearchEngine } from '@/services/search';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { CookbookMutationResult } from '../hooks/useCookbookData';
import { PersonalRatingControl } from './PersonalRatingControl';
import { RecipePickerDialog } from './RecipePickerDialog';

export interface PersonalRatingsSectionProps {
  readonly ratings: readonly PersonalRatingRecord[];
  readonly ratingByRecipeId: ReadonlyMap<string, PersonalRatingRecord>;
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly engine: DiscoverySearchEngine | null;
  readonly onSetRating: (
    recipeId: string,
    rating: number,
    recipeName?: string,
  ) => Promise<CookbookMutationResult<PersonalRatingRecord>>;
  readonly onClearRating: (
    ratingId: string,
    expectedRevision: number,
    recipeName?: string,
  ) => Promise<CookbookMutationResult>;
}

/**
 * Private Personal Ratings tab panel inside My Cookbook (S8-D3; Blueprint §5.5, §12.1, D06):
 * - Strictly private overall 1–5 recipe ratings, synced with Recipe Details Overview.
 * - Independent from per-session ratings in Cooking History.
 * - Zero public ratings, zero community reviews, zero Highest Rated sort.
 */
export function PersonalRatingsSection({
  ratings,
  ratingByRecipeId,
  recipeById,
  engine,
  onSetRating,
  onClearRating,
}: PersonalRatingsSectionProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [ratingTarget, setRatingTarget] = useState<CatalogueRecipeSummary | null>(null);
  const [pendingRecipeId, setPendingRecipeId] = useState<string | null>(null);

  const handleSet = async (recipeId: string, nextValue: number, recipeName?: string) => {
    setPendingRecipeId(recipeId);
    try {
      await onSetRating(recipeId, nextValue, recipeName);
    } finally {
      setPendingRecipeId(null);
    }
  };

  const handleClear = async (record: PersonalRatingRecord, recipeName?: string) => {
    setPendingRecipeId(record.recipeId);
    try {
      await onClearRating(record.ratingId, record.revision, recipeName);
    } finally {
      setPendingRecipeId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
            Private Personal Ratings ({ratings.length})
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Your private 1–5 overall ratings stored only on this device. These are separate from
            individual Cooking Studio session ratings in History.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => setIsPickerOpen(true)}
          className="gap-2"
        >
          <Star className="h-4 w-4" aria-hidden="true" />
          <span>Rate a Recipe</span>
        </Button>
      </div>

      {ratings.length === 0 ? (
        <EmptyState
          icon={<Star className="h-6 w-6" aria-hidden="true" />}
          title="No private ratings yet"
          description="Rate dishes from 1 to 5 for your own reference here or on any Recipe Details page. Ratings always stay private on your device."
          action={
            <Button
              type="button"
              variant="primary"
              onClick={() => setIsPickerOpen(true)}
              className="gap-2"
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              <span>Rate Your First Recipe</span>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3" aria-label="Private recipe ratings">
          {ratings.map((record) => {
            const recipe = recipeById.get(record.recipeId);
            const detailPath = buildRecipeDetailsPath(record.recipeId);
            const label = recipe ? recipe.name : `Recipe ${record.recipeId}`;
            const isPending = pendingRecipeId === record.recipeId;

            return (
              <li key={record.ratingId}>
                <Surface
                  variant="card"
                  padding="sm"
                  radius="lg"
                  className="flex flex-wrap items-center justify-between gap-4 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {recipe ? (
                      <>
                        <h3 className="truncate font-[family-name:var(--font-heading)] text-base font-semibold sm:text-lg">
                          <Link
                            to={detailPath}
                            className="text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                          >
                            {recipe.name}
                          </Link>
                        </h3>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {recipe.cuisineDisplay} · {recipe.difficulty}
                        </p>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertCircle
                          className="h-4 w-4 text-[var(--color-status-warning)]"
                          aria-hidden="true"
                        />
                        <h3 className="font-[family-name:var(--font-heading)] text-base font-semibold">
                          <Link
                            to={detailPath}
                            className="text-[var(--color-text-primary)] no-underline hover:underline"
                          >
                            Recipe Unavailable
                          </Link>
                        </h3>
                        <Badge tone="warning">ID: {record.recipeId}</Badge>
                      </div>
                    )}
                  </div>

                  <PersonalRatingControl
                    recipeName={label}
                    value={record.rating}
                    size="sm"
                    isPending={isPending}
                    onChange={(nextVal) => handleSet(record.recipeId, nextVal, label)}
                    onClear={() => handleClear(record, label)}
                  />
                </Surface>
              </li>
            );
          })}
        </ul>
      )}

      <RecipePickerDialog
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title="Choose a Recipe to Rate"
        description="Select a recipe from the local catalogue to save a private 1–5 overall rating."
        engine={engine}
        onSelectRecipe={(recipe) => setRatingTarget(recipe)}
      />

      <Dialog
        isOpen={ratingTarget !== null}
        onClose={() => setRatingTarget(null)}
        title={ratingTarget ? `Rate "${ratingTarget.name}"` : 'Rate Recipe'}
        description="Your overall rating stays private on this device and syncs with Recipe Details."
        size="sm"
        footer={
          <Button type="button" variant="secondary" onClick={() => setRatingTarget(null)}>
            Done
          </Button>
        }
      >
        {ratingTarget && (
          <PersonalRatingControl
            recipeName={ratingTarget.name}
            value={ratingByRecipeId.get(ratingTarget.recipeId)?.rating ?? null}
            isPending={pendingRecipeId === ratingTarget.recipeId}
            onChange={async (val) => {
              await handleSet(ratingTarget.recipeId, val, ratingTarget.name);
            }}
            onClear={
              ratingByRecipeId.get(ratingTarget.recipeId)
                ? async () => {
                    const existing = ratingByRecipeId.get(ratingTarget.recipeId);
                    if (existing) {
                      await handleClear(existing, ratingTarget.name);
                    }
                  }
                : undefined
            }
          />
        )}
      </Dialog>
    </div>
  );
}
