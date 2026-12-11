import { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle, ThumbsDown } from 'lucide-react';
import { FavouriteButton, RecipeCard } from '@/components/recipe';
import { Badge, IngredientChip, type IngredientChipStatus } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import type { CardAllergyEvaluation } from '@/services/allergy';
import {
  UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
  type MatchedIngredientState,
  type RecipeMatchResult,
} from '@/services/ingredients';

export interface MatchRecipeCardProps {
  readonly match: RecipeMatchResult;
  readonly allergyEvaluation: CardAllergyEvaluation;
  readonly isFavourite: boolean;
  readonly isFavouritePending: boolean;
  readonly onToggleFavourite: () => void;
}

function toChipStatus(state: MatchedIngredientState): IngredientChipStatus {
  if (state === 'partial') return 'shortage';
  return state;
}

/**
 * Renders a matched recipe reusing the shared Stage 3/4 RecipeCard and FavouriteButton,
 * accompanied by factual essential-ingredient match counts, Detailed Mode uncertainty
 * explanations, and neutral non-allergy D02 disliked-ingredient indicators.
 */
export function MatchRecipeCard({
  match,
  allergyEvaluation,
  isFavourite,
  isFavouritePending,
  onToggleFavourite,
}: MatchRecipeCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const { recipe } = match;

  const summaryNote = `${match.availableEssentialCount + match.substitutedEssentialCount}/${match.totalEssentialCount} essential`;

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex-1">
        <RecipeCard
          recipeId={recipe.recipeId}
          name={recipe.name}
          cuisineDisplay={recipe.cuisineDisplay}
          totalTimeMins={recipe.totalTimeMins}
          difficulty={recipe.difficulty}
          placeholderKey={recipe.placeholderKey}
          to={buildRecipeDetailsPath(recipe.recipeId)}
          allergyIndicator={allergyEvaluation.status}
          allergyLabel={allergyEvaluation.label}
          metaNote={summaryNote}
          action={
            <FavouriteButton
              recipeName={recipe.name}
              isFavourite={isFavourite}
              isPending={isFavouritePending}
              onToggle={onToggleFavourite}
            />
          }
        />
      </div>

      {/* Match details panel placed cleanly outside RecipeCard's stretched-link Surface */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="green">{match.availableEssentialCount} Available</Badge>
          {match.substitutedEssentialCount > 0 && (
            <Badge tone="terracotta">{match.substitutedEssentialCount} Substituted</Badge>
          )}
          {match.partialEssentialCount > 0 && (
            <Badge tone="warning">{match.partialEssentialCount} Partial</Badge>
          )}
          {match.missingEssentialCount > 0 && (
            <Badge tone="danger">{match.missingEssentialCount} Missing</Badge>
          )}
          {match.classificationReason === 'quantity_unverified' && (
            <Badge tone="neutral">Quantity unverified</Badge>
          )}
        </div>

        {/* Exact Blueprint message when Detailed Mode quantity verification is unreliable */}
        {match.hasQuantityUncertainty && (
          <p className="mt-2 inline-flex items-center gap-1.5 font-medium text-[var(--color-text-secondary)]">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {UNABLE_TO_VERIFY_QUANTITY_MESSAGE} ({match.unverifiableEssentialCount}{' '}
              {match.unverifiableEssentialCount === 1 ? 'ingredient' : 'ingredients'})
            </span>
          </p>
        )}

        {/* D02 / S5-D4: Strictly neutral non-allergy indicator for disliked ingredients */}
        {match.dislikes.hasDislikedIngredients && (
          <div className="mt-2">
            <Badge tone="neutral" className="gap-1">
              <ThumbsDown className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                Contains disliked:{' '}
                {match.dislikes.matchedDislikes.map((d) => d.displayName).join(', ')}
              </span>
            </Badge>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowBreakdown((prev) => !prev)}
          aria-expanded={showBreakdown}
          className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-1 font-medium text-[var(--color-accent-primary)] hover:underline"
        >
          <span>{showBreakdown ? 'Hide ingredients' : 'View ingredients'}</span>
          {showBreakdown ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {showBreakdown && (
          <div className="mt-2.5 space-y-2 border-t border-[var(--color-border-subtle)] pt-2.5">
            <div className="flex flex-wrap gap-1.5">
              {match.essentialIngredients.map((detail) => (
                <div key={detail.ingredientId} className="inline-flex flex-col gap-0.5">
                  <IngredientChip
                    label={
                      detail.substitution
                        ? `${detail.canonicalName} → ${detail.substitution.substituteCanonicalName}`
                        : detail.canonicalName
                    }
                    quantity={detail.requirementSummary}
                    status={toChipStatus(detail.state)}
                    className="min-h-8 px-2.5 py-0.5 text-xs"
                  />
                  {detail.quantityNotice && (
                    <span className="pl-2 text-[11px] text-[var(--color-text-muted)]">
                      {detail.quantityNotice}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {match.optionalIngredients.length > 0 && (
              <div className="space-y-1 pt-1">
                <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                  Optional / garnish (not counted):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {match.optionalIngredients.map((detail) => (
                    <IngredientChip
                      key={detail.ingredientId}
                      label={detail.canonicalName}
                      quantity={detail.requirementSummary}
                      status={detail.state === 'missing' ? 'neutral' : toChipStatus(detail.state)}
                      className="min-h-8 px-2.5 py-0.5 text-xs"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
