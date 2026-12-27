import type { ReactNode } from 'react';
import { Badge, Surface } from '@/components/ui';
import type { SemanticTone } from '@/types/common';
import { cn } from '@/utils/cn';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  badge?: string;
  badgeTone?: SemanticTone;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  headingLevel?: 'h1' | 'h2' | 'h3';
  className?: string;
}

/** Contextual empty state for pages, search results, lists, and Coming Soon views (Blueprint §4.2). */
export function EmptyState({
  title,
  description,
  icon,
  badge,
  badgeTone = 'neutral',
  action,
  secondaryAction,
  headingLevel = 'h2',
  className,
}: EmptyStateProps) {
  const HeadingTag = headingLevel;

  return (
    <Surface
      variant="card"
      padding="lg"
      radius="xl"
      className={cn('mx-auto flex max-w-xl flex-col items-center space-y-4 text-center', className)}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-accent-highlight-soft)] text-[var(--color-accent-primary)]"
        >
          {icon}
        </div>
      )}

      {badge && <Badge tone={badgeTone}>{badge}</Badge>}

      <div className="space-y-2">
        <HeadingTag className="text-2xl font-semibold sm:text-3xl">{title}</HeadingTag>
        <p className="mx-auto max-w-md text-sm text-[var(--color-text-secondary)] sm:text-base">
          {description}
        </p>
      </div>

      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {action}
          {secondaryAction}
        </div>
      )}
    </Surface>
  );
}
