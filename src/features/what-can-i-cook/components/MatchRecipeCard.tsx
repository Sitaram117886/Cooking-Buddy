import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, HelpCircle, ListChecks, ThumbsDown } from 'lucide-react';
import { FavouriteButton, RecipeCard } from '@/components/recipe';
import {
  Badge,
  Button,
  IngredientChip,
  ResponsivePanel,
  type IngredientChipStatus,
} from '@/components/ui';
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

function formatCompactDuration(minutes: number | null): string {
  if (minutes === null || minutes <= 0) return '—';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

/**
 * Renders a matched recipe reusing the shared Stage 3/4 RecipeCard and FavouriteButton,
 * accompanied by factual essential-ingredient match counts, Detailed Mode uncertainty
 * explanations, and neutral non-allergy D02 disliked-ingredient indicators.
 *
 * - Desktop (>=640px): unchanged standard card + inline Match details panel below.
 * - Mobile (<640px): compact 2-column four-part card with a mobile Details button opening
 *   a ResponsivePanel bottom sheet for the full ingredient breakdown (UX-D6).
 */
export function MatchRecipeCard({
  match,
  allergyEvaluation,
  isFavourite,
  isFavouritePending,
  onToggleFavourite,
}: MatchRecipeCardProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const { recipe } = match;

  const coveredCount = match.availableEssentialCount + match.substitutedEssentialCount;
  const summaryNote = `${coveredCount}/${match.totalEssentialCount} essential`;
  const compactMatchTone: 'green' | 'warning' | 'danger' =
    match.missingEssentialCount === 0 && match.partialEssentialCount === 0
      ? 'green'
      : match.missingEssentialCount <= 3
        ? 'warning'
        : 'danger';
  const compactMatchLabel =
    match.missingEssentialCount === 0 && match.partialEssentialCount === 0
      ? `${coveredCount}/${match.totalEssentialCount}`
      : `${coveredCount}/${match.totalEssentialCount}`;

  const breakdownContent = (
    <div className="space-y-3 text-xs">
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

      {match.hasQuantityUncertainty && (
        <p className="inline-flex items-center gap-1.5 font-medium text-[var(--color-text-secondary)]">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {UNABLE_TO_VERIFY_QUANTITY_MESSAGE} ({match.unverifiableEssentialCount}{' '}
            {match.unverifiableEssentialCount === 1 ? 'ingredient' : 'ingredients'})
          </span>
        </p>
      )}

      {match.dislikes.hasDislikedIngredients && (
        <div>
          <Badge tone="neutral" className="gap-1">
            <ThumbsDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              Contains disliked:{' '}
              {match.dislikes.matchedDislikes.map((d) => d.displayName).join(', ')}
            </span>
          </Badge>
        </div>
      )}

      <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-2.5">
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
    </div>
  );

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
          mobileCompactGrid
          mobileBottomLeft={
            <Badge tone={compactMatchTone} className="px-1.5 py-0 text-[10px]">
              {compactMatchLabel}
            </Badge>
          }
          mobileBottomRight={
            <div className="flex items-center gap-1">
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--color-text-secondary)]">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{formatCompactDuration(recipe.totalTimeMins)}</span>
              </span>
              <button
                type="button"
                aria-label={`Ingredient details for ${recipe.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setMobileDetailsOpen(true);
                }}
                className="relative z-10 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]/95 text-[var(--color-accent-primary)] transition-colors hover:bg-[var(--color-accent-primary-soft)]"
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          }
          action={
            <FavouriteButton
              recipeName={recipe.name}
              isFavourite={isFavourite}
              isPending={isFavouritePending}
              compactOnMobile
              onToggle={onToggleFavourite}
            />
          }
        />
      </div>

      {/* Desktop (>=640px) inline Match details panel preserved unchanged */}
      <div className="hidden rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-xs sm:block">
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

      {/* Mobile (<640px) Ingredient Match Details Sheet (UX-D6) */}
      <ResponsivePanel
        isOpen={mobileDetailsOpen}
        onClose={() => setMobileDetailsOpen(false)}
        title={recipe.name}
        description={`${summaryNote} · ${recipe.cuisineDisplay}`}
        footer={
          <Button variant="primary" onClick={() => setMobileDetailsOpen(false)}>
            Done
          </Button>
        }
      >
        {breakdownContent}
      </ResponsivePanel>
    </div>
  );
}
