import { useMemo } from 'react';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, IngredientChip, ResponsivePanel } from '@/components/ui';
import { isPersonalRecipeId, ROUTES } from '@/constants/routes';
import type {
  AllergyPreferenceRecord,
  CookingSessionRecipeSnapshot,
  DislikedIngredientEntry,
  MeasurementSystem,
} from '@/database/types';
import { ServingsControl } from '@/features/recipe-details/components/ServingsControl';
import { getWhatCanICookSessionState } from '@/hooks/useWhatCanICook';
import { evaluateSnapshotAllergies } from '@/services/cooking';
import { evaluateRecipeDislikes, scaleRecipeIngredients } from '@/services/ingredients';
import type { FullCatalogueRecipeIngredient } from '@/types/catalogue';

export interface CookingIngredientsPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly snapshot: CookingSessionRecipeSnapshot;
  readonly servings: number;
  readonly isOwner: boolean;
  readonly measurementSystem: MeasurementSystem;
  readonly activeUserAllergies: readonly AllergyPreferenceRecord[];
  readonly dislikedIngredients: readonly DislikedIngredientEntry[];
  readonly onChangeServings: (nextServings: number) => void;
}

/**
 * Cooking Studio Ingredient Panel (Blueprint §7.2, §8.3; S7-D2, S7-D6):
 * - Dynamically scales quantities strictly from immutable original `snapshot` quantities (1–100).
 * - Displays What Can I Cook? availability when selected in the current SPA session.
 * - Evaluates verified vs. `needs_review` allergies, coconut policy note, and persistent disclaimer
 *   purely from the immutable snapshot (zero live catalogue dependency).
 * - Keeps D02 disliked ingredients strictly separate from Allergy Information.
 */
export function CookingIngredientsPanel({
  isOpen,
  onClose,
  snapshot,
  servings,
  isOwner,
  measurementSystem,
  activeUserAllergies,
  dislikedIngredients,
  onChangeServings,
}: CookingIngredientsPanelProps) {
  const isPersonalRecipe = isPersonalRecipeId(snapshot.recipeId);
  const fullShapedIngredients = useMemo<FullCatalogueRecipeIngredient[]>(
    () =>
      snapshot.ingredients.map((ing) => ({
        position: ing.position,
        ingredientId: ing.ingredientId,
        categoryId: ing.categoryId ?? null,
        resolutionStatus: ing.ingredientId ? 'mapped' : 'unmapped',
        originalText: ing.originalText,
        displayName: ing.displayName,
        normalizedName: ing.normalizedName ?? ing.displayName.trim().toLowerCase(),
        quantity: ing.quantity,
        quantityMax: ing.quantityMax,
        unit: ing.unit,
        unitNormalized: ing.unitNormalized,
        quantityType: ing.quantityType,
        prepNote: ing.prepNote,
        role: ing.role,
      })),
    [snapshot.ingredients],
  );

  const scaled = useMemo(
    () =>
      scaleRecipeIngredients(
        { servings: snapshot.baseServings, ingredients: fullShapedIngredients },
        servings,
        measurementSystem,
      ),
    [fullShapedIngredients, measurementSystem, servings, snapshot.baseServings],
  );

  const allergyEval = useMemo(
    () => evaluateSnapshotAllergies(snapshot, activeUserAllergies),
    [activeUserAllergies, snapshot],
  );

  const dislikeEval = useMemo(() => {
    const ingredientIdSet = new Set(
      snapshot.ingredients.map((i) => i.ingredientId).filter((id): id is string => id !== null),
    );
    const canonicalNormMap = new Map(
      snapshot.ingredients
        .filter((i): i is typeof i & { ingredientId: string } => i.ingredientId !== null)
        .map((i) => [i.ingredientId, (i.normalizedName ?? i.displayName).trim().toLowerCase()]),
    );
    return evaluateRecipeDislikes(
      ingredientIdSet,
      dislikedIngredients,
      new Map(),
      new Set(),
      canonicalNormMap,
    );
  }, [dislikedIngredients, snapshot.ingredients]);

  const whatCanICook = getWhatCanICookSessionState();
  const availabilityByIngredientId = useMemo(() => {
    const map = new Map<string, 'available' | 'missing'>();
    if (whatCanICook.selectedIngredients.length === 0) {
      return map;
    }
    const selectedIds = new Set(
      whatCanICook.selectedIngredients
        .map((s) => s.ingredientId)
        .filter((id): id is string => id !== null),
    );
    for (const ing of snapshot.ingredients) {
      if (ing.ingredientId) {
        map.set(ing.ingredientId, selectedIds.has(ing.ingredientId) ? 'available' : 'missing');
      }
    }
    return map;
  }, [snapshot.ingredients, whatCanICook.selectedIngredients]);

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Ingredients &amp; Allergies"
      description={
        isPersonalRecipe
          ? 'Personal recipe ingredients are displayed as written without leaving Cooking Studio.'
          : 'Quantities scale from the original recipe snapshot without leaving Cooking Studio.'
      }
      width="lg"
    >
      <div className="space-y-5">
        {/* S7-D2 Active-session serving adjuster */}
        <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-3.5">
          {isOwner ? (
            <ServingsControl
              servings={servings}
              baseServings={snapshot.baseServings}
              onChange={onChangeServings}
            />
          ) : (
            <p className="text-sm font-medium text-[var(--color-text-primary)]">
              Servings: {servings} (read-only while another tab controls this session)
            </p>
          )}
          {isPersonalRecipe && servings !== snapshot.baseServings && (
            <div
              role="status"
              data-testid="personal-recipe-no-scale-notice"
              className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)] p-2.5 text-xs text-[var(--color-status-warning-hover)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Personal recipe quantities are free-text and do not scale automatically. Amounts
                below remain as written for{' '}
                <strong>
                  {snapshot.baseServings} {snapshot.baseServings === 1 ? 'serving' : 'servings'}
                </strong>
                .
              </span>
            </div>
          )}
          {isPersonalRecipe && servings === snapshot.baseServings && (
            <p className="text-xs text-[var(--color-text-muted)]">
              Personal recipe ingredient quantities are free-text and do not scale automatically if
              servings change.
            </p>
          )}
        </div>

        {/* Allergy Summary (verified vs needs_review + persistent disclaimer) */}
        <section aria-label="Session allergy information" className="space-y-2.5">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
            Allergy Information
          </h3>

          {isPersonalRecipe && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-3 text-xs text-[var(--color-text-secondary)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Personal recipes use free-text ingredients and are not automatically checked against
                your allergen profile. Review every ingredient carefully before cooking.
              </span>
            </div>
          )}

          {allergyEval.confirmedConflicts.length > 0 && (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/35 bg-[var(--color-status-danger-soft)] p-3 text-xs text-[var(--color-status-danger-hover)]"
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                Confirmed allergy conflict
              </p>
              <ul className="mt-1 list-disc pl-5">
                {allergyEval.confirmedConflicts.map((group) => (
                  <li key={group.allergenId}>
                    <strong>{group.allergenName}</strong>:{' '}
                    {group.verifiedIngredients.map((i) => i.ingredientName).join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {allergyEval.incompleteWarnings.length > 0 && (
            <div
              role="status"
              className="rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning-soft)] p-3 text-xs text-[var(--color-status-warning-hover)]"
            >
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Verify product labels (needs review)
              </p>
              <ul className="mt-1 list-disc pl-5">
                {allergyEval.incompleteWarnings.map((group) => (
                  <li key={group.allergenId}>
                    <strong>{group.allergenName}</strong>:{' '}
                    {group.needsReviewIngredients.map((i) => i.ingredientName).join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {allergyEval.coconutPolicyNote && (
            <p className="rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-2.5 text-xs text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">Coconut note:</strong>{' '}
              {allergyEval.coconutPolicyNote.policy}
            </p>
          )}

          {!allergyEval.hasUserAllergies && (
            <p className="text-xs text-[var(--color-text-secondary)]">
              No personal allergies are configured.{' '}
              <Link to={ROUTES.SETTINGS_ALLERGIES} className="underline">
                Manage allergies in Settings
              </Link>
              .
            </p>
          )}

          <p className="text-xs text-[var(--color-text-muted)]">{allergyEval.safetyDisclaimer}</p>
        </section>

        {/* D02 Disliked Ingredients — strictly separate from Allergy Information */}
        {dislikeEval.hasDislikedIngredients && (
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] p-3 text-xs text-[var(--color-text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Includes disliked preference ingredient(s):{' '}
              <strong>{dislikeEval.matchedDislikes.map((m) => m.displayName).join(', ')}</strong>{' '}
              (not an allergy warning).
            </span>
          </div>
        )}

        {/* Ingredients List */}
        <section
          aria-label={isPersonalRecipe ? 'Personal recipe ingredients' : 'Scaled ingredients'}
          className="space-y-2"
        >
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
            Ingredients ({isPersonalRecipe ? snapshot.ingredients.length : scaled.rows.length})
          </h3>
          {isPersonalRecipe ? (
            <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]">
              {snapshot.ingredients.map((ing) => (
                <li key={ing.position} className="space-y-1 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {ing.displayName}
                    </span>
                    {ing.rawQuantityText ? (
                      <span className="text-sm font-semibold text-[var(--color-accent-highlight)]">
                        {ing.rawQuantityText}
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--color-text-muted)]">As written</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-[var(--color-border-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]">
              {scaled.rows.map((row) => {
                const ingId = row.ingredient.ingredientId;
                const availState = ingId ? availabilityByIngredientId.get(ingId) : undefined;
                const chipStatus =
                  availState === 'available' ||
                  availState === 'missing' ||
                  availState === 'substituted' ||
                  availState === 'shortage'
                    ? availState
                    : null;
                const allergenCues = ingId ? (allergyEval.cuesByIngredientId.get(ingId) ?? []) : [];

                return (
                  <li key={row.ingredient.position} className="space-y-1 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {row.ingredient.displayName}
                        {row.ingredient.prepNote ? (
                          <span className="font-normal text-[var(--color-text-secondary)]">
                            {' '}
                            ({row.ingredient.prepNote})
                          </span>
                        ) : null}
                      </span>

                      <span className="text-sm font-semibold text-[var(--color-accent-highlight)] tabular-nums">
                        {row.adjustedDisplay}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                      {row.showOriginalSecondary && <span>Original: {row.originalDisplay}</span>}
                      {row.retainedOriginalDueToNonlinearity && row.nonlinear.guidanceLabel && (
                        <Badge tone="neutral">Guidance: {row.nonlinear.guidanceLabel}</Badge>
                      )}
                      {row.ingredient.role === 'optional' && <Badge tone="neutral">Optional</Badge>}
                      {chipStatus && <IngredientChip label={chipStatus} status={chipStatus} />}
                      {allergenCues
                        .filter((cue) => cue.matchesUserAllergy)
                        .map((cue) => (
                          <Badge
                            key={`${cue.allergenId}-${cue.verificationStatus}`}
                            tone={cue.verificationStatus === 'verified' ? 'danger' : 'warning'}
                          >
                            {cue.verificationStatus === 'verified'
                              ? `Allergy: ${cue.allergenName}`
                              : `Verify: ${cue.allergenName}`}
                          </Badge>
                        ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </ResponsivePanel>
  );
}
