import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Check,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/utils/cn';

export type IngredientChipStatus =
  'neutral' | 'selected' | 'available' | 'missing' | 'substituted' | 'shortage';

export interface IngredientChipProps {
  label: string;
  quantity?: string;
  status?: IngredientChipStatus;
  onRemove?: () => void;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

const STATUS_META: Record<
  IngredientChipStatus,
  { classes: string; icon?: LucideIcon; srLabel?: string }
> = {
  neutral: {
    classes:
      'border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]',
  },
  selected: {
    classes:
      'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]',
    icon: Check,
    srLabel: 'Selected',
  },
  available: {
    classes:
      'border-[var(--color-status-success)]/40 bg-[var(--color-status-success-soft)] text-[var(--color-status-success-hover)]',
    icon: Check,
    srLabel: 'Available',
  },
  missing: {
    classes:
      'border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] text-[var(--color-status-danger-hover)]',
    icon: AlertCircle,
    srLabel: 'Missing',
  },
  substituted: {
    classes:
      'border-[var(--color-accent-highlight)]/40 bg-[var(--color-accent-highlight-soft)] text-[var(--color-accent-highlight)]',
    icon: ArrowLeftRight,
    srLabel: 'Substituted',
  },
  shortage: {
    classes:
      'border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)] text-[var(--color-status-warning-hover)]',
    icon: AlertTriangle,
    srLabel: 'Quantity shortage',
  },
};

/**
 * Text-first ingredient chip with optional quantity and accessible status semantics (Blueprint §4.1, §15.5).
 * Colour is never the sole status indicator; each semantic state includes a distinct icon and screen-reader label.
 */
export function IngredientChip({
  label,
  quantity,
  status = 'neutral',
  onRemove,
  onClick,
  disabled = false,
  className,
}: IngredientChipProps) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  const content = (
    <>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {meta.srLabel && <span className="sr-only">{meta.srLabel}: </span>}
      <span className="font-medium">{label}</span>
      {quantity && (
        <span className="rounded-[var(--radius-pill)] bg-black/5 px-1.5 py-0.5 text-xs">
          {quantity}
        </span>
      )}
    </>
  );

  if (onClick && !onRemove) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(
          'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1.5 text-sm transition-colors duration-[var(--motion-fast)] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-55',
          meta.classes,
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1 text-sm',
        meta.classes,
        onRemove && 'pr-1',
        className,
      )}
    >
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className="inline-flex cursor-pointer items-center gap-1.5 disabled:cursor-not-allowed"
        >
          {content}
        </button>
      ) : (
        content
      )}

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Remove ${label}`}
          className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] transition-colors hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
