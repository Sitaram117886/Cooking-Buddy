import { Minus, Plus, RotateCcw } from 'lucide-react';
import { MAX_SERVINGS, MIN_SERVINGS } from '@/services/ingredients';
import { Button } from '@/components/ui';

export interface ServingsControlProps {
  readonly servings: number;
  readonly baseServings: number;
  readonly onChange: (nextServings: number) => void;
}

/**
 * Accessible recipe serving adjuster (1–100) with reset-to-original action (S6-D2).
 * Adjusts only the current recipe view; never modifies global `preferences.defaultServings`.
 */
export function ServingsControl({ servings, baseServings, onChange }: ServingsControlProps) {
  const isScaled = servings !== baseServings;

  const handleDecrement = () => {
    if (servings > MIN_SERVINGS) {
      onChange(servings - 1);
    }
  };

  const handleIncrement = () => {
    if (servings < MAX_SERVINGS) {
      onChange(servings + 1);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          id="servings-control-label"
          className="text-sm font-semibold text-[var(--color-text-primary)]"
        >
          Servings
        </span>

        <div
          role="group"
          aria-labelledby="servings-control-label"
          className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-0.5 shadow-[var(--shadow-subtle)]"
        >
          <button
            type="button"
            onClick={handleDecrement}
            disabled={servings <= MIN_SERVINGS}
            aria-label="Decrease servings"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>

          <output
            aria-live="polite"
            aria-atomic="true"
            className="min-w-12 px-2 text-center text-base font-semibold text-[var(--color-text-primary)] tabular-nums"
          >
            {servings}
          </output>

          <button
            type="button"
            onClick={handleIncrement}
            disabled={servings >= MAX_SERVINGS}
            aria-label="Increase servings"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isScaled && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(baseServings)}
            className="gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to original ({baseServings})
          </Button>
        )}
      </div>

      {isScaled && (
        <p className="text-xs text-[var(--color-text-muted)]">
          Scaled from original {baseServings} {baseServings === 1 ? 'serving' : 'servings'} (does
          not change your global default servings setting).
        </p>
      )}
    </div>
  );
}
