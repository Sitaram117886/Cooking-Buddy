import { useState } from 'react';
import { Badge, Button, ResponsivePanel } from '@/components/ui';
import type { CookingSessionRecipeSnapshot } from '@/database/types';
import { formatTimerDuration } from '@/services/cooking';

export interface RecipeStepsDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly snapshot: CookingSessionRecipeSnapshot;
  readonly activeStepId: string | null;
}

/**
 * Full Recipe Steps Drawer accessible without leaving Cooking Studio or interrupting timers (§8.1, §8.3).
 * Preserves English/Original (Hindi) toggle whenever source instructions differ (S6-D6).
 */
export function RecipeStepsDrawer({
  isOpen,
  onClose,
  snapshot,
  activeStepId,
}: RecipeStepsDrawerProps) {
  const [showOriginalLanguage, setShowOriginalLanguage] = useState(false);

  const rawOriginal = snapshot.sourceInstructions.rawOriginal.trim();
  const rawTranslated = snapshot.sourceInstructions.rawTranslated.trim();
  const hasAlternateOriginal = rawOriginal.length > 0 && rawOriginal !== rawTranslated;

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Full Recipe Steps"
      description="Reference the complete recipe instructions without interrupting active timers."
      width="lg"
    >
      <div className="space-y-4">
        {hasAlternateOriginal && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-3 py-2">
            <span className="text-xs font-medium text-[var(--color-text-secondary)]">
              Instruction language
            </span>
            <div className="flex gap-1.5">
              <Button
                type="button"
                variant={!showOriginalLanguage ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setShowOriginalLanguage(false)}
              >
                English
              </Button>
              <Button
                type="button"
                variant={showOriginalLanguage ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setShowOriginalLanguage(true)}
              >
                Original Source
              </Button>
            </div>
          </div>
        )}

        {showOriginalLanguage && hasAlternateOriginal ? (
          <div
            lang="hi"
            className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-4 text-sm leading-relaxed whitespace-pre-line text-[var(--color-text-primary)]"
          >
            {rawOriginal}
          </div>
        ) : (
          <ol className="space-y-3">
            {snapshot.steps.map((step) => {
              const isCurrentStep = step.stepId === activeStepId;
              return (
                <li
                  key={step.stepId}
                  className={`space-y-1.5 rounded-[var(--radius-md)] border p-3.5 ${
                    isCurrentStep
                      ? 'border-[var(--color-accent-primary)] bg-[var(--cb-cream-100)]'
                      : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold tracking-wide text-[var(--color-text-muted)] uppercase">
                      Step {step.order}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isCurrentStep && <Badge tone="terracotta">Current task</Badge>}
                      {step.durationSeconds !== null && (
                        <Badge tone="neutral">{formatTimerDuration(step.durationSeconds)}</Badge>
                      )}
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--color-text-primary)]">
                    {step.text}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </ResponsivePanel>
  );
}
