import type { HTMLAttributes, ReactNode } from 'react';
import type { SemanticTone } from '@/types/common';
import { cn } from '@/utils/cn';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: SemanticTone;
  icon?: ReactNode;
}

const TONE_CLASSES: Record<SemanticTone, string> = {
  neutral:
    'bg-[var(--cb-neutral-200)] text-[var(--color-text-primary)] border border-[var(--color-border-subtle)]',
  terracotta:
    'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)] border border-[var(--color-border-subtle)]',
  green:
    'bg-[var(--color-accent-secondary-soft)] text-[var(--color-accent-secondary-hover)] border border-[var(--color-border-subtle)]',
  warning:
    'bg-[var(--color-status-warning-soft)] text-[var(--color-status-warning-hover)] border border-[var(--color-border-subtle)]',
  danger:
    'bg-[var(--color-status-danger-soft)] text-[var(--color-status-danger-hover)] border border-[var(--color-border-subtle)]',
};

export function Badge({ tone = 'neutral', icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-xs font-medium tracking-wide',
        TONE_CLASSES[tone],
        className,
      )}
      {...rest}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
