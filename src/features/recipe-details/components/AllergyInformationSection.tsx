import { AlertTriangle, CheckCircle2, Info, Settings, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import type { DetailedRecipeAllergyEvaluation } from '@/services/allergy';

export interface AllergyInformationSectionProps {
  readonly evaluation: DetailedRecipeAllergyEvaluation;
}

/**
 * Always-visible Allergy Information section (#allergy-information) adhering to Blueprint §14.3 & S6-D5:
 * - Clearly distinguishes confirmed (`verified`) conflicts from `needs_review` uncertainty warnings.
 * - Never claims a recipe is allergy-safe (`canGuaranteeSafety: false`).
 * - Always displays the cross-contamination disclaimer.
 * - Explains when no personal allergies are configured and links to Settings.
 * - Surfaces V1.0 coconut policy note where applicable.
 * - Strictly excludes D02 disliked ingredients.
 */
export function AllergyInformationSection({ evaluation }: AllergyInformationSectionProps) {
  return (
    <section
      id="allergy-information"
      aria-labelledby="allergy-info-heading"
      className="scroll-mt-[var(--recipe-sticky-offset,148px)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="allergy-info-heading"
          className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]"
        >
          Allergy Information
        </h2>

        <Link
          to={ROUTES.SETTINGS_ALLERGIES}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--color-accent-primary)] underline-offset-2 hover:underline"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Manage allergy preferences
        </Link>
      </div>

      <Surface variant="elevated" className="space-y-4 p-4 sm:p-6">
        {/* Status summary banner */}
        {evaluation.status === 'confirmed_conflict' && (
          <div
            role="alert"
            className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] p-4 text-[var(--color-status-danger-hover)]"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-base font-semibold">Confirmed Allergy Conflict Detected</h3>
                <p className="mt-0.5 text-sm">
                  This recipe contains ingredients with verified mappings matching your saved
                  allergy preferences:
                </p>
              </div>
            </div>

            <ul className="space-y-2 pl-7 text-sm">
              {evaluation.confirmedConflicts.map((group) => (
                <li key={group.allergenId} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{group.allergenName}</span>
                    {group.userSeverity && (
                      <Badge tone="danger">Severity: {group.userSeverity}</Badge>
                    )}
                  </div>
                  {group.verifiedIngredients.length > 0 && (
                    <p className="text-xs">
                      Listed in:{' '}
                      {group.verifiedIngredients.map((ing) => ing.ingredientName).join(', ')}
                    </p>
                  )}
                  {group.verifiedIngredients[0]?.evidenceNote && (
                    <p className="text-xs opacity-90">
                      {group.verifiedIngredients[0].evidenceNote}
                    </p>
                  )}
                  {group.userNotes && (
                    <p className="text-xs italic">Your allergy note: {group.userNotes}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Uncertain / needs_review warnings — NEVER presented as confirmed conflicts (S6-D5) */}
        {(evaluation.incompleteWarnings.length > 0 ||
          evaluation.hasUnresolvedOrAmbiguousIngredients) && (
          <div
            role="status"
            className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)] p-4 text-[var(--color-status-warning-hover)]"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-base font-semibold">
                  Incomplete Allergy Information — Verify Product Labels
                </h3>
                <p className="mt-0.5 text-sm">
                  The following items have potential compound-ingredient or cross-contamination
                  allergen risks that are not verified confirmations. Always check packaging labels
                  before cooking:
                </p>
              </div>
            </div>

            {evaluation.incompleteWarnings.length > 0 && (
              <ul className="space-y-2 pl-7 text-sm">
                {evaluation.incompleteWarnings.map((group) => (
                  <li key={group.allergenId} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{group.allergenName}</span>
                      <Badge tone="warning">Needs review</Badge>
                    </div>
                    {group.needsReviewIngredients.map((ing) => (
                      <p key={`${group.allergenId}-${ing.ingredientId}`} className="text-xs">
                        <strong>{ing.ingredientName}:</strong> {ing.evidenceNote}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            )}

            {evaluation.hasUnresolvedOrAmbiguousIngredients && (
              <p className="pl-7 text-xs">
                This recipe also contains unresolved or ambiguous ingredient entries whose allergen
                status cannot be verified automatically.
              </p>
            )}
          </div>
        )}

        {evaluation.status === 'no_listed_conflict' && (
          <div className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--cb-cream-100)] p-4 text-sm text-[var(--color-text-secondary)]">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent-secondary)]"
              aria-hidden="true"
            />
            <div>
              <h3 className="font-semibold text-[var(--color-text-primary)]">
                No listed conflict detected
              </h3>
              <p className="mt-0.5">
                None of your {evaluation.userAllergyCount} saved{' '}
                {evaluation.userAllergyCount === 1 ? 'allergy matches' : 'allergies match'} the
                mapped listed ingredients in this recipe. This does not guarantee the recipe is
                allergen-free — always verify packaged ingredients and preparation surfaces.
              </p>
            </div>
          </div>
        )}

        {evaluation.status === 'no_user_allergies' && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4 text-sm text-[var(--color-text-secondary)]">
            <div className="flex items-start gap-2.5">
              <Info
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <div>
                <h3 className="font-semibold text-[var(--color-text-primary)]">
                  No personal allergies configured
                </h3>
                <p className="mt-0.5">
                  Configure your allergies in Settings to receive personalized conflict and
                  uncertainty warnings across recipe cards, details, and Cooking Studio.
                </p>
              </div>
            </div>
            <Link
              to={ROUTES.SETTINGS_ALLERGIES}
              className="inline-flex min-h-10 shrink-0 items-center rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-200)]"
            >
              Configure allergies
            </Link>
          </div>
        )}

        {/* Complete transparent inventory of all mapped recipe allergens */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Mapped Allergens in Listed Ingredients
          </h3>

          {evaluation.allRecipeAllergens.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No allergens from the 13-allergen reference catalogue are mapped to this recipe&apos;s
              listed ingredients. Absence of a mapping does not guarantee an allergen-free dish.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {evaluation.allRecipeAllergens.map((group) => (
                <li
                  key={group.allergenId}
                  className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)]/60 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {group.allergenName}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {group.verifiedIngredients.length > 0 && (
                        <Badge tone={group.userMatched ? 'danger' : 'neutral'}>Verified</Badge>
                      )}
                      {group.needsReviewIngredients.length > 0 && (
                        <Badge tone="warning">Needs review</Badge>
                      )}
                    </div>
                  </div>

                  {group.verifiedIngredients.length > 0 && (
                    <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
                      <strong>Verified source:</strong>{' '}
                      {group.verifiedIngredients.map((i) => i.ingredientName).join(', ')}
                    </p>
                  )}

                  {group.needsReviewIngredients.length > 0 && (
                    <p className="mt-1 text-xs text-[var(--color-status-warning-hover)]">
                      <strong>Verify label:</strong>{' '}
                      {group.needsReviewIngredients.map((i) => i.ingredientName).join(', ')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Documented V1.0 coconut policy note when applicable */}
        {evaluation.coconutPolicyNote && (
          <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5 text-xs text-[var(--color-text-secondary)]">
            <p className="font-semibold text-[var(--color-text-primary)]">
              Coconut note ({evaluation.coconutPolicyNote.matchedIngredientNames.join(', ')})
            </p>
            <p className="mt-1 leading-relaxed">{evaluation.coconutPolicyNote.policy}</p>
          </div>
        )}

        {/* Always-present cross-contamination safety disclaimer (Blueprint §14.3, S6-D5) */}
        <div
          role="note"
          className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--cb-beige-100)] p-3.5 text-xs leading-relaxed text-[var(--color-text-secondary)]"
        >
          <strong className="font-semibold text-[var(--color-text-primary)]">
            Important safety notice:
          </strong>{' '}
          {evaluation.safetyDisclaimer}
        </div>
      </Surface>
    </section>
  );
}
