import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { UiSize } from '@/types/common';
import { cn } from '@/utils/cn';

export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'destructive' | 'caution' | 'positive';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: UiSize;
  isLoading?: boolean;
  leadingIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)] border border-transparent shadow-[var(--shadow-subtle)]',
  secondary:
    'bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)] border border-[var(--color-border-strong)]',
  ghost:
    'bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-accent-primary-soft)] border border-transparent',
  destructive:
    'bg-[var(--color-status-danger)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-status-danger-hover)] border border-transparent',
  caution:
    'bg-[var(--color-status-warning)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-status-warning-hover)] border border-transparent',
  positive:
    'bg-[var(--color-status-success)] text-[var(--color-text-on-accent)] hover:bg-[var(--color-status-success-hover)] border border-transparent',
};

const SIZE_CLASSES: Record<UiSize, string> = {
  sm: 'min-h-9 px-3.5 py-1.5 text-sm rounded-[var(--radius-sm)] gap-1.5',
  md: 'min-h-11 px-5 py-2.5 text-sm sm:text-base rounded-[var(--radius-md)] gap-2',
  lg: 'min-h-12 px-6 py-3 text-base rounded-[var(--radius-lg)] gap-2.5',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    type = 'button',
    isLoading = false,
    disabled,
    leadingIcon,
    className,
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || isLoading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center font-medium transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] disabled:cursor-not-allowed disabled:opacity-55',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leadingIcon && <span aria-hidden="true">{leadingIcon}</span>
      )}
      <span>{children}</span>
    </button>
  );
});
