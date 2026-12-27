import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export type SurfaceVariant = 'card' | 'elevated' | 'hero';
export type SurfacePadding = 'none' | 'sm' | 'md' | 'lg';
export type SurfaceRadius = 'md' | 'lg' | 'xl';

export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
  padding?: SurfacePadding;
  radius?: SurfaceRadius;
}

const VARIANT_CLASSES: Record<SurfaceVariant, string> = {
  card: 'bg-[image:var(--bg-card-gradient)] border border-[var(--color-border-subtle)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),var(--shadow-subtle)]',
  elevated:
    'bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] shadow-[inset_0_1px_0_rgba(255,255,255,0.72),var(--shadow-elevated)]',
  hero: 'bg-[image:var(--bg-hero-gradient)] border border-[var(--color-border-subtle)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),var(--shadow-subtle)]',
};

const PADDING_CLASSES: Record<SurfacePadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const RADIUS_CLASSES: Record<SurfaceRadius, string> = {
  md: 'rounded-[var(--radius-md)]',
  lg: 'rounded-[var(--radius-lg)]',
  xl: 'rounded-[var(--radius-xl)]',
};

export function Surface({
  variant = 'card',
  padding = 'md',
  radius = 'lg',
  className,
  ...rest
}: SurfaceProps) {
  return (
    <div
      className={cn(
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        RADIUS_CLASSES[radius],
        className,
      )}
      {...rest}
    />
  );
}
