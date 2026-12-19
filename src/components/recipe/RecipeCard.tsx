import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, Clock, ShieldAlert } from 'lucide-react';
import { Badge, Surface } from '@/components/ui';
import { cn } from '@/utils/cn';
import { RecipeIllustration } from './RecipeIllustration';
import type { RecipePlaceholderKey } from './RecipePlaceholderImage';

export type RecipeDifficulty = 'Easy' | 'Medium' | 'Hard';
export type RecipeCardAllergyIndicator = 'conflict' | 'incomplete' | 'none';

export interface RecipeCardProps {
  recipeId: string;
  name: string;
  cuisineDisplay: string;
  totalTimeMins: number | null;
  difficulty?: RecipeDifficulty | null;
  placeholderKey?: RecipePlaceholderKey | string;
  variant?: 'standard' | 'compact';
  to?: string;
  onSelect?: (recipeId: string) => void;
  allergyIndicator?: RecipeCardAllergyIndicator;
  allergyLabel?: string;
  metaNote?: string;
  action?: ReactNode;
  className?: string;
}

function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || minutes <= 0) {
    return 'Time unspecified';
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} hr` : `${hours} hr ${rem} min`;
}

function getDifficultyTone(difficulty: RecipeDifficulty): 'green' | 'warning' | 'terracotta' {
  if (difficulty === 'Easy') return 'green';
  if (difficulty === 'Medium') return 'warning';
  return 'terracotta';
}

/**
 * Presentational Standard and Compact Recipe Card (Blueprint §4.1, §5.5, §6.2).
 * Displays only verified recipe metadata — never public ratings, popularity, or unapproved diet claims.
 */
export function RecipeCard({
  recipeId,
  name,
  cuisineDisplay,
  totalTimeMins,
  difficulty,
  placeholderKey = 'placeholder-indian',
  variant = 'standard',
  to,
  onSelect,
  allergyIndicator = 'none',
  allergyLabel,
  metaNote,
  action,
  className,
}: RecipeCardProps) {
  const timeText = formatDurationMinutes(totalTimeMins);
  const isInteractive = Boolean(to || onSelect);

  const interactiveSurfaceClasses = isInteractive
    ? 'group relative cursor-pointer transition-[transform,box-shadow,border-color] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] hover:-translate-y-1 hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-elevated)] active:translate-y-0 active:scale-[0.99] active:shadow-[var(--shadow-subtle)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100'
    : 'relative';

  const stretchedTriggerClasses =
    "text-[var(--color-text-primary)] transition-colors duration-[var(--motion-fast)] group-hover:text-[var(--color-accent-primary)] focus-visible:text-[var(--color-accent-primary)] focus-visible:underline after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-lg)] after:content-['']";

  const allergyBadge =
    allergyIndicator === 'conflict' ? (
      <Badge tone="danger" className="gap-1">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{allergyLabel ?? 'Allergy conflict'}</span>
      </Badge>
    ) : allergyIndicator === 'incomplete' ? (
      <Badge tone="warning" className="gap-1">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{allergyLabel ?? 'Allergy info incomplete'}</span>
      </Badge>
    ) : null;

  const clampedName = (
    <span className={variant === 'compact' ? 'block truncate' : 'line-clamp-2'}>{name}</span>
  );

  const titleElement = to ? (
    <Link to={to} className={cn('block no-underline', stretchedTriggerClasses)}>
      {clampedName}
    </Link>
  ) : onSelect ? (
    <button
      type="button"
      onClick={() => onSelect(recipeId)}
      className={cn('block w-full cursor-pointer text-left', stretchedTriggerClasses)}
    >
      {clampedName}
    </button>
  ) : (
    clampedName
  );

  if (variant === 'compact') {
    return (
      <article className={className}>
        <Surface
          variant="card"
          padding="sm"
          radius="lg"
          className={cn('flex items-center gap-3.5', interactiveSurfaceClasses)}
        >
          <div className="w-20 shrink-0 sm:w-24">
            <RecipeIllustration
              recipeId={recipeId}
              placeholderKey={placeholderKey}
              aspectRatio="square"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="min-w-0 text-base font-semibold sm:text-lg">{titleElement}</h3>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
              <span>{cuisineDisplay}</span>
              <span aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {timeText}
              </span>
              {difficulty && <Badge tone={getDifficultyTone(difficulty)}>{difficulty}</Badge>}
            </div>

            {(allergyBadge || metaNote) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {allergyBadge}
                {metaNote && (
                  <span className="text-xs text-[var(--color-text-muted)]">{metaNote}</span>
                )}
              </div>
            )}
          </div>

          {action && <div className="relative z-10 shrink-0">{action}</div>}
        </Surface>
      </article>
    );
  }

  return (
    <article className={cn('h-full', className)}>
      <Surface
        variant="card"
        padding="none"
        radius="lg"
        className={cn('flex h-full flex-col overflow-hidden', interactiveSurfaceClasses)}
      >
        <div className="relative p-3 pb-0">
          <RecipeIllustration
            recipeId={recipeId}
            placeholderKey={placeholderKey}
            aspectRatio="4/3"
          />
          {action && <div className="absolute top-5 right-5 z-10">{action}</div>}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{cuisineDisplay}</Badge>
              {difficulty && <Badge tone={getDifficultyTone(difficulty)}>{difficulty}</Badge>}
            </div>

            <h3 className="text-lg leading-snug font-semibold">{titleElement}</h3>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {timeText}
              </span>
              {metaNote && (
                <span className="truncate text-[var(--color-text-muted)]">{metaNote}</span>
              )}
            </div>

            {allergyBadge && <div>{allergyBadge}</div>}
          </div>
        </div>
      </Surface>
    </article>
  );
}
