import type { ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button, Surface } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  preservedInputNote?: string;
  secondaryAction?: ReactNode;
  headingLevel?: 'h1' | 'h2' | 'h3';
  className?: string;
}

/**
 * Friendly error state with retry callback and preserved-input reassurance (Blueprint §4.2).
 * Never silently discards user input when recovering from an error.
 */
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
  isRetrying = false,
  preservedInputNote,
  secondaryAction,
  headingLevel = 'h2',
  className,
}: ErrorStateProps) {
  const HeadingTag = headingLevel;

  return (
    <Surface
      variant="elevated"
      padding="lg"
      radius="xl"
      role="alert"
      className={cn('mx-auto max-w-xl space-y-4 border-[var(--color-status-danger)]/30', className)}
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-status-danger-soft)] text-[var(--color-status-danger)]"
        >
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <HeadingTag className="text-xl font-semibold sm:text-2xl">{title}</HeadingTag>
          <p className="text-sm text-[var(--color-text-secondary)] sm:text-base">{message}</p>
          {preservedInputNote && (
            <p className="text-xs font-medium text-[var(--color-status-success-hover)]">
              {preservedInputNote}
            </p>
          )}
        </div>
      </div>

      {(onRetry || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {onRetry && (
            <Button
              variant="primary"
              onClick={onRetry}
              isLoading={isRetrying}
              leadingIcon={<RotateCcw className="h-4 w-4" />}
            >
              {retryLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </Surface>
  );
}
