import { Star, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface PersonalRatingControlProps {
  readonly recipeName: string;
  readonly value: number | null;
  readonly onChange: (rating: number) => void | Promise<void>;
  readonly onClear?: () => void | Promise<void>;
  readonly isPending?: boolean;
  readonly size?: 'sm' | 'md';
  readonly className?: string;
}

const RATING_VALUES = [1, 2, 3, 4, 5] as const;

/**
 * Accessible private 1–5 overall recipe rating control (S8-D3; Blueprint §5.5, §12.1, D06).
 * Strictly private & local — never public/community ratings, and strictly independent
 * of Cooking Studio per-session ratings (`cookingHistory.personalRating`).
 */
export function PersonalRatingControl({
  recipeName,
  value,
  onChange,
  onClear,
  isPending = false,
  size = 'md',
  className,
}: PersonalRatingControlProps) {
  const starSizeClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]/90 px-3 py-2',
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-primary)]">
        <span>{value !== null ? `Your rating: ${value}/5` : 'Your rating: Not rated'}</span>
        <span className="text-[var(--color-text-muted)]">(Private)</span>
      </div>

      <div
        role="group"
        aria-label={`Private overall rating for ${recipeName}`}
        className="inline-flex items-center gap-0.5"
      >
        {RATING_VALUES.map((star) => {
          const isFilled = value !== null && star <= value;
          const isSelected = value === star;
          return (
            <button
              key={star}
              type="button"
              disabled={isPending}
              aria-label={`Rate ${recipeName} ${star} out of 5`}
              aria-pressed={isSelected}
              onClick={() => {
                if (isPending || value === star) return;
                void onChange(star);
              }}
              className={cn(
                'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] transition-colors hover:bg-[var(--cb-gold-100)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50',
                isFilled
                  ? 'text-[var(--cb-gold-600)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--cb-gold-600)]',
              )}
            >
              <Star
                className={cn(starSizeClass, isFilled && 'fill-[var(--cb-gold-600)]')}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {value !== null && onClear && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (isPending) return;
            void onClear();
          }}
          aria-label={`Clear private rating for ${recipeName}`}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear</span>
        </button>
      )}
    </div>
  );
}
