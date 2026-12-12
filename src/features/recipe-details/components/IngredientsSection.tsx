import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { Badge, IngredientChip, Surface, type IngredientChipStatus } from '@/components/ui';
import type { DetailedRecipeAllergyEvaluation } from '@/services/allergy';
import type {
  MatchedIngredientDetail,
  ScaledRecipeIngredientsResult,
  SingleRecipeIngredientAnalysis,
} from '@/services/ingredients';

export interface IngredientsSectionProps {
  readonly scaled: ScaledRecipeIngredientsResult;
  readonly analysis: SingleRecipeIngredientAnalysis;
  readonly allergyEvaluation: DetailedRecipeAllergyEvaluation;
}

function mapMatchStateToChipStatus(state: MatchedIngredientDetail['state']): IngredientChipStatus {
  switch (state) {
    case 'available':
      return 'available';
    case 'substituted':
      return 'substituted';
    case 'partial':
      return 'shortage';
    case 'missing':
      return 'missing';
  }
}

function matchStateLabel(detail: MatchedIngredientDetail): string {
  switch (detail.state) {
    case 'available':
      return 'Available';
    case 'substituted':
      return detail.substitution
        ? `Substituted (${detail.substitution.substituteCanonicalName})`
        : 'Substituted';
    case 'partial':
      return 'Quantity shortage';
    case 'missing':
      return 'Missing';
  }
}

/**
 * Ingredients section (#ingredients) adhering to S6-D3, S6-D4, S6-D11:
 * - Prominent adjusted quantity with secondary original authored quantity when changed.
 * - Nonlinear ingredients retain original authored quantities when scaled + generic guidance
 *   explicitly distinguished from recipe-author guidance.
 * - Preserves `originalText`, `prepNote`, `Optional` badge, Stage 5 matching status,
 *   allergy cues, and strictly separate neutral D02 disliked indicators.
 */
export function IngredientsSection({
  scaled,
  analysis,
  allergyEvaluation,
}: IngredientsSectionProps) {
  const dislikedCanonicalIds = new Set<string>(
    analysis.dislikes.matchedDislikes
      .map((d) => d.ingredientId)
      .filter((id): id is string => Boolean(id)),
  );

  const hasAnyUnitConversion = scaled.rows.some((r) => r.wasUnitConverted);

  return (
    <section
      id="ingredients"
      aria-labelledby="ingredients-heading"
      className="scroll-mt-[var(--recipe-sticky-offset,148px)] space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="ingredients-heading"
            className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]"
          >
            Ingredients
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            Showing {scaled.rows.length} {scaled.rows.length === 1 ? 'ingredient' : 'ingredients'}{' '}
            for{' '}
            <strong className="font-semibold text-[var(--color-text-primary)]">
              {scaled.selectedServings} {scaled.selectedServings === 1 ? 'serving' : 'servings'}
            </strong>
            {hasAnyUnitConversion ? ` (${scaled.measurementSystem} display units)` : ''}.
          </p>
        </div>
      </div>

      {/* S6-D3: Clearly distinguish generic cooking guidance from recipe-author guidance */}
      {scaled.hasRetainedNonlinearIngredients && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--cb-gold-100)]/50 p-3.5 text-sm text-[var(--color-text-secondary)]"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-highlight)]"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold text-[var(--color-text-primary)]">
              General cooking guidance (not from the recipe author):
            </strong>{' '}
            Salt, spices, chillies, and leavening agents keep their original authored quantities
            when servings change so you can adjust to taste or scale cautiously.
          </p>
        </div>
      )}

      <Surface variant="elevated" className="p-4 sm:p-5">
        <ul data-testid="ingredients-bullet-list" className="space-y-2.5">
          {scaled.rows.map((row) => {
            const { ingredient } = row;
            const matchDetail =
              analysis.hasActiveSelection && ingredient.ingredientId
                ? analysis.detailByIngredientAndRole.get(
                    `${ingredient.ingredientId}::${ingredient.role}`,
                  )
                : undefined;

            const allergenCues = ingredient.ingredientId
              ? (allergyEvaluation.cuesByIngredientId.get(ingredient.ingredientId) ?? [])
              : [];
            const userAllergenCues = allergenCues.filter((c) => c.matchesUserAllergy);
            const isDisliked = Boolean(
              ingredient.ingredientId && dislikedCanonicalIds.has(ingredient.ingredientId),
            );

            return (
              <li
                key={`${ingredient.position}-${ingredient.ingredientId ?? ingredient.normalizedName}`}
                className="flex items-start gap-3 py-0.5"
              >
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--cb-terracotta-500)]"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="font-semibold text-[var(--color-text-primary)]">
                        {row.adjustedDisplay}
                      </span>

                      {row.isApproximate &&
                        !row.adjustedDisplay.toLowerCase().includes('approx') && (
                          <span className="text-xs font-medium text-[var(--color-text-muted)]">
                            (approx.)
                          </span>
                        )}

                      <span className="text-[15px] font-medium text-[var(--color-text-primary)]">
                        {ingredient.displayName}
                      </span>

                      {ingredient.prepNote && (
                        <span className="text-sm text-[var(--color-text-secondary)]">
                          — {ingredient.prepNote}
                        </span>
                      )}

                      {ingredient.role === 'optional' && <Badge tone="neutral">Optional</Badge>}
                    </div>

                    {/* Secondary original authored quantity whenever scaling or conversion changed it (S6-D11) */}
                    {row.showOriginalSecondary && (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Original authored quantity: {row.originalDisplay}
                      </p>
                    )}

                    {/* Generic nonlinear guidance badge (S6-D3) — never attributed to recipe author */}
                    {row.retainedOriginalDueToNonlinearity && row.nonlinear.guidanceLabel && (
                      <p className="text-xs font-medium text-[var(--color-accent-highlight)]">
                        General guidance: {row.nonlinear.guidanceLabel} (original quantity retained)
                      </p>
                    )}

                    {/* Preserved verbatim source line for regional names / parentheticals (S6-D11) */}
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Listed as: {ingredient.originalText}
                    </p>

                    {/* Detailed Mode uncertainty notice (Blueprint §5.3, §7.2) */}
                    {matchDetail?.quantityNotice && (
                      <p className="text-xs font-medium text-[var(--color-status-warning-hover)]">
                        {matchDetail.quantityNotice}
                      </p>
                    )}

                    {matchDetail?.substitution?.notes && (
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Substitution note: {matchDetail.substitution.notes}
                      </p>
                    )}
                  </div>

                  {/* Status, allergy, and separate D02 dislike cues */}
                  {(matchDetail || userAllergenCues.length > 0 || isDisliked) && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:max-w-[42%] sm:justify-end">
                      {matchDetail && (
                        <IngredientChip
                          status={mapMatchStateToChipStatus(matchDetail.state)}
                          label={matchStateLabel(matchDetail)}
                          className="min-h-8 px-2.5 py-0.5 text-xs"
                        />
                      )}

                      {userAllergenCues.map((cue) =>
                        cue.verificationStatus === 'verified' ? (
                          <Badge key={`${cue.allergenId}-verified`} tone="danger" className="gap-1">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            <span>Allergy: {cue.allergenName}</span>
                          </Badge>
                        ) : (
                          <Badge key={`${cue.allergenId}-review`} tone="warning" className="gap-1">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>Check {cue.allergenName}</span>
                          </Badge>
                        ),
                      )}

                      {/* Strictly neutral D02 disliked cue, separate from allergy badges */}
                      {isDisliked && <Badge tone="neutral">Disliked preference</Badge>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Surface>
    </section>
  );
}
