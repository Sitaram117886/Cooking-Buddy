import type { ReactNode } from 'react';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { cn } from '@/utils/cn';

export type CapabilityNoticeTone = 'info' | 'warning' | 'danger';

export interface CapabilityStatusNoticeProps {
  readonly tone: CapabilityNoticeTone;
  readonly categoryLabel?: string;
  readonly title: string;
  readonly description: string;
  readonly steps?: readonly string[];
  readonly actions?: ReactNode;
  readonly testId?: string;
  readonly className?: string;
}

const TONE_STYLES: Record<
  CapabilityNoticeTone,
  { container: string; iconColor: string; headingColor: string }
> = {
  info: {
    container: 'border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)]',
    iconColor: 'text-[var(--color-accent-primary)]',
    headingColor: 'text-[var(--color-text-primary)]',
  },
  warning: {
    container: 'border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)]/80',
    iconColor: 'text-[var(--color-status-warning-hover)]',
    headingColor: 'text-[var(--color-status-warning-hover)]',
  },
  danger: {
    container: 'border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)]',
    iconColor: 'text-[var(--color-status-danger-hover)]',
    headingColor: 'text-[var(--color-status-danger-hover)]',
  },
};

/**
 * Reusable accessible status and recovery callout for Settings browser permissions
 * and browser capabilities. Uses `role="alert"` for error/blocked states and
 * `role="status"` for informational notices.
 */
export function CapabilityStatusNotice({
  tone,
  categoryLabel,
  title,
  description,
  steps,
  actions,
  testId,
  className,
}: CapabilityStatusNoticeProps) {
  const styles = TONE_STYLES[tone];
  const Icon = tone === 'danger' ? ShieldAlert : tone === 'warning' ? AlertTriangle : Info;
  const role = tone === 'danger' ? 'alert' : 'status';

  return (
    <div
      role={role}
      data-testid={testId}
      className={cn(
        'space-y-2.5 rounded-[var(--radius-md)] border p-3.5 text-xs leading-relaxed text-[var(--color-text-secondary)] sm:text-sm',
        styles.container,
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', styles.iconColor)} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          {categoryLabel && (
            <p className="text-[11px] font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
              {categoryLabel}
            </p>
          )}
          <p className={cn('font-semibold', styles.headingColor)}>{title}</p>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {description}
          </p>
        </div>
      </div>

      {steps && steps.length > 0 && (
        <ol className="list-decimal space-y-1 pl-6 text-xs text-[var(--color-text-secondary)]">
          {steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      )}

      {actions && <div className="flex flex-wrap items-center gap-2 pt-0.5 pl-6">{actions}</div>}
    </div>
  );
}
