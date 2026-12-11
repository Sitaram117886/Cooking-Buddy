import { useState } from 'react';
import { AlertTriangle, Clock, ExternalLink, Info, Languages, Lightbulb } from 'lucide-react';
import { Badge, Surface } from '@/components/ui';
import type { FullCatalogueRecipe } from '@/types/catalogue';
import { cn } from '@/utils/cn';

export interface InstructionsSectionProps {
  readonly recipe: FullCatalogueRecipe;
}

function formatStepDuration(durationSeconds: number): string {
  if (durationSeconds < 60) {
    return `${durationSeconds} sec`;
  }
  const mins = Math.round(durationSeconds / 60);
  return `${mins} min${mins === 1 ? '' : 's'}`;
}

/**
 * Instructions & Provenance section (#instructions) adhering to Blueprint §5.4 & S6-D6:
 * - Renders a clean single instruction block when `steps.length === 1` without inventing splits.
 * - Extensible for multi-step recipes, step durations, ingredient references, tips, and warnings
 *   whenever present in data (omitting all missing fields cleanly).
 * - Inline English Translation / Original Source (Hindi) toggle for the 14 genuinely translated recipes.
 * - Compact Source & Provenance disclosure citing CC0 1.0 and marking raw `Diet` as unverified.
 */
export function InstructionsSection({ recipe }: InstructionsSectionProps) {
  const rawOriginal = recipe.source.Instructions ?? '';
  const rawTranslated = recipe.source.TranslatedInstructions ?? '';
  const hasDistinctOriginalTranslation =
    rawOriginal.trim().length > 0 &&
    rawTranslated.trim().length > 0 &&
    rawOriginal.trim() !== rawTranslated.trim();

  const [viewLanguage, setViewLanguage] = useState<'translated' | 'original'>('translated');

  const isMultiStep = recipe.steps.length > 1;

  return (
    <section
      id="instructions"
      aria-labelledby="instructions-heading"
      className="scroll-mt-[var(--recipe-sticky-offset,148px)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="instructions-heading"
          className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[var(--color-text-primary)]"
        >
          Instructions
        </h2>

        {hasDistinctOriginalTranslation && (
          <div
            role="group"
            aria-label="Instruction language"
            className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-0.5 shadow-[var(--shadow-subtle)]"
          >
            <button
              type="button"
              aria-pressed={viewLanguage === 'translated'}
              onClick={() => setViewLanguage('translated')}
              className={cn(
                'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3.5 py-1.5 text-xs font-semibold transition-colors',
                viewLanguage === 'translated'
                  ? 'bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
              )}
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              English Translation
            </button>
            <button
              type="button"
              aria-pressed={viewLanguage === 'original'}
              onClick={() => setViewLanguage('original')}
              className={cn(
                'inline-flex min-h-10 cursor-pointer items-center rounded-[var(--radius-pill)] px-3.5 py-1.5 text-xs font-semibold transition-colors',
                viewLanguage === 'original'
                  ? 'bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
              )}
            >
              Original Source (Hindi)
            </button>
          </div>
        )}
      </div>

      <Surface variant="elevated" className="space-y-5 p-4 sm:p-6">
        {hasDistinctOriginalTranslation && viewLanguage === 'original' ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--color-text-muted)]">
              Verbatim original source instructions (preserved unchanged):
            </p>
            <div
              lang="hi"
              className="text-base leading-relaxed whitespace-pre-line text-[var(--color-text-primary)]"
            >
              {rawOriginal.trim()}
            </div>
          </div>
        ) : isMultiStep ? (
          <ol className="space-y-4">
            {recipe.steps.map((step) => (
              <li
                key={step.stepId}
                className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--color-accent-primary)]">
                    Step {step.order}
                  </span>
                  {step.durationSeconds !== null && step.durationSeconds > 0 && (
                    <Badge tone="neutral" className="gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatStepDuration(step.durationSeconds)}
                    </Badge>
                  )}
                </div>

                <p className="mt-2 text-base leading-relaxed whitespace-pre-line text-[var(--color-text-primary)]">
                  {step.text}
                </p>

                {step.ingredientReferences && step.ingredientReferences.length > 0 && (
                  <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                    Ingredients used: {step.ingredientReferences.join(', ')}
                  </p>
                )}

                {step.tips && step.tips.length > 0 && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--cb-gold-100)]/60 p-2.5 text-xs text-[var(--color-text-secondary)]">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{step.tips.join(' ')}</span>
                  </div>
                )}

                {step.warnings && step.warnings.length > 0 && (
                  <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--color-status-warning-soft)] p-2.5 text-xs text-[var(--color-status-warning-hover)]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{step.warnings.join(' ')}</span>
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <div className="space-y-3">
            {recipe.steps[0]?.durationSeconds !== null &&
              recipe.steps[0]?.durationSeconds !== undefined &&
              recipe.steps[0].durationSeconds > 0 && (
                <Badge tone="neutral" className="gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatStepDuration(recipe.steps[0].durationSeconds)}
                </Badge>
              )}

            <div className="text-base leading-relaxed whitespace-pre-line text-[var(--color-text-primary)]">
              {recipe.steps[0]?.text ?? rawTranslated.trim()}
            </div>

            {recipe.steps[0]?.tips && recipe.steps[0].tips.length > 0 && (
              <div className="flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--cb-gold-100)]/60 p-3 text-xs text-[var(--color-text-secondary)]">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{recipe.steps[0].tips.join(' ')}</span>
              </div>
            )}

            {recipe.steps[0]?.warnings && recipe.steps[0].warnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--color-status-warning-soft)] p-3 text-xs text-[var(--color-status-warning-hover)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{recipe.steps[0].warnings.join(' ')}</span>
              </div>
            )}
          </div>
        )}

        {/* Compact Source & Provenance disclosure (S6-D6, D07) */}
        <details className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-4 py-3 text-xs text-[var(--color-text-secondary)]">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-[var(--color-text-primary)]">
            <Info className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
            Source &amp; Provenance
          </summary>

          <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <dt className="font-medium text-[var(--color-text-muted)]">Dataset &amp; Licence</dt>
              <dd className="mt-0.5 text-[var(--color-text-primary)]">
                IndianFoodDatasetCSV.csv (CC0 1.0 Public Domain) · Record #
                {recipe.sourceTraceability.sourceSrno}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[var(--color-text-muted)]">
                Catalogue ID &amp; Version
              </dt>
              <dd className="mt-0.5 text-[var(--color-text-primary)]">
                {recipe.recipeId} (v{recipe.catalogueVersion})
              </dd>
            </div>
            {recipe.dietProvenance.rawLabel && (
              <div className="sm:col-span-2">
                <dt className="font-medium text-[var(--color-text-muted)]">
                  Source Diet Label (Unverified)
                </dt>
                <dd className="mt-0.5 text-[var(--color-text-primary)]">
                  {recipe.dietProvenance.rawLabel}{' '}
                  <span className="text-[var(--color-text-muted)]">
                    — Unverified source label preserved for provenance only; not a verified dietary,
                    nutritional, or allergy guarantee.
                  </span>
                </dd>
              </div>
            )}
            {recipe.sourceTraceability.sourceUrl && (
              <div className="sm:col-span-2">
                <dt className="font-medium text-[var(--color-text-muted)]">Original Source URL</dt>
                <dd className="mt-0.5">
                  <a
                    href={recipe.sourceTraceability.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 break-all text-[var(--color-accent-primary)] underline-offset-2 hover:underline"
                  >
                    <span>{recipe.sourceTraceability.sourceUrl}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </details>
      </Surface>
    </section>
  );
}
