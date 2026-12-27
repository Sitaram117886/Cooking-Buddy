import { ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { Badge, IngredientChip, Surface } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import {
  UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
  type SingleRecipeIngredientAnalysis,
} from '@/services/ingredients';

export interface IngredientAnalysisSummaryProps {
  readonly analysis: SingleRecipeIngredientAnalysis;
  readonly isScaled: boolean;
}

/**
 * Ingredient Analysis block positioned immediately after Overview (Blueprint §5.4).
 * Reuses Stage 5 matching results when What Can I Cook? has an active in-memory selection,
 * or presents a helpful discovery link when opened directly from Explore/Search.
 */
export function IngredientAnalysisSummary({ analysis, isScaled }: IngredientAnalysisSummaryProps) {
  if (!analysis.hasActiveSelection) {
    return (
      <Surface
        variant="card"
        aria-label="Ingredient Analysis"
        className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary)]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
              Ingredient Analysis
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
              Select the ingredients you have on hand in What Can I Cook? to see available, missing,
              substituted, and quantity-shortage states for this recipe.
            </p>
          </div>
        </div>

        <Link
          to={ROUTES.WHAT_CAN_I_COOK}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] no-underline transition-colors hover:bg-[var(--cb-beige-200)]"
        >
          <span>Check my ingredients</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Surface>
    );
  }

  const modeLabel = analysis.mode === 'detailed' ? 'Detailed Mode' : 'Quick Mode';

  return (
    <Surface variant="card" aria-label="Ingredient Analysis" className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
            Ingredient Analysis
          </h2>
          <Badge tone="neutral">{modeLabel}</Badge>
          {analysis.mode === 'detailed' && isScaled && (
            <Badge tone="terracotta">Checked for scaled servings</Badge>
          )}
        </div>

        <Link
          to={ROUTES.WHAT_CAN_I_COOK}
          className="text-sm font-medium text-[var(--color-accent-primary)] underline-offset-2 hover:underline"
        >
          Edit selected ingredients ({analysis.selectedCount})
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <IngredientChip
          status="available"
          label={`${analysis.availableEssentialCount} available`}
        />
        {analysis.substitutedEssentialCount > 0 && (
          <IngredientChip
            status="substituted"
            label={`${analysis.substitutedEssentialCount} substituted`}
          />
        )}
        {analysis.partialEssentialCount > 0 && (
          <IngredientChip
            status="shortage"
            label={`${analysis.partialEssentialCount} quantity shortage`}
          />
        )}
        {analysis.missingEssentialCount > 0 && (
          <IngredientChip status="missing" label={`${analysis.missingEssentialCount} missing`} />
        )}
      </div>

      {analysis.hasQuantityUncertainty && (
        <p className="text-xs text-[var(--color-status-warning-hover)]">
          {UNABLE_TO_VERIFY_QUANTITY_MESSAGE} for {analysis.unverifiableEssentialCount} essential{' '}
          {analysis.unverifiableEssentialCount === 1 ? 'ingredient' : 'ingredients'} (missing
          entered amount, incompatible units, approximate requirement, or scaled seasoning).
        </p>
      )}
    </Surface>
  );
}
