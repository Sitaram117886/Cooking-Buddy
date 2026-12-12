import { ArrowLeft, ChefHat, Play } from 'lucide-react';
import { Badge, Button, Container, Surface } from '@/components/ui';
import type { PreparedRecipePreview } from '@/hooks/useCookingSession';

export interface PreparationScreenProps {
  readonly preview: PreparedRecipePreview;
  readonly countdownSeconds: number;
  readonly onSkipAndStart: () => void;
  readonly onCancelBackToRecipe: () => void;
}

/**
 * UX-D3 Preparation Screen:
 * Brief 10-second calm transition before a new Cooking Studio session begins.
 * Zero IndexedDB session record is created while on this screen — cancelling back
 * to Recipe Details leaves zero orphan sessions. Bypassed automatically when resuming.
 */
export function PreparationScreen({
  preview,
  countdownSeconds,
  onSkipAndStart,
  onCancelBackToRecipe,
}: PreparationScreenProps) {
  return (
    <Container className="py-8 sm:py-12">
      <Surface
        variant="elevated"
        data-testid="cooking-prep-screen"
        className="mx-auto max-w-xl space-y-6 p-6 text-center sm:p-8"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--cb-cream-200)] text-[var(--cb-terracotta-600)]">
          <ChefHat className="h-7 w-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-[var(--cb-terracotta-600)] uppercase">
            Get Ready to Cook
          </p>
          <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-3xl">
            {preview.recipeName}
          </h1>
          {preview.originalRecipeName && (
            <p className="text-sm text-[var(--color-text-muted)]" lang="hi">
              {preview.originalRecipeName}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge tone="neutral">{preview.cuisineDisplay}</Badge>
          <Badge tone="neutral">
            {preview.servings} {preview.servings === 1 ? 'serving' : 'servings'}
          </Badge>
          <Badge tone="neutral">
            {preview.totalSteps} {preview.totalSteps === 1 ? 'instruction' : 'instructions'}
          </Badge>
          {preview.totalTasks > 1 && (
            <Badge tone="terracotta">{preview.totalTasks} cooking tasks</Badge>
          )}
        </div>

        <div
          className="mx-auto flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-[var(--cb-saffron-400)] bg-[var(--cb-cream-100)] shadow-[var(--shadow-subtle)]"
          aria-live="polite"
          aria-atomic="true"
        >
          <span
            data-testid="prep-countdown-value"
            className="font-mono text-4xl font-bold text-[var(--color-text-primary)] tabular-nums"
          >
            {countdownSeconds}
          </span>
          <span className="text-[11px] font-medium text-[var(--color-text-muted)]">sec</span>
        </div>

        <p className="mx-auto max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Gather your ingredients and cookware. Cooking Studio starts automatically when the
          countdown finishes, or skip straight in whenever you&apos;re ready.
        </p>

        <div className="flex flex-col items-center justify-center gap-3 pt-1 sm:flex-row">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onSkipAndStart}
            className="w-full sm:w-auto"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Skip &amp; Start Cooking
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={onCancelBackToRecipe}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Recipe Details
          </Button>
        </div>
      </Surface>
    </Container>
  );
}
