import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  backTo?: string;
  backLabel?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  backTo,
  backLabel = 'Back',
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('cb-page-header-veil pt-6 pb-4 sm:pt-8 sm:pb-6', className)}>
      <Container className="space-y-3">
        {backTo && (
          <div>
            <Link
              to={backTo}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] pr-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{backLabel}</span>
            </Link>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            {eyebrow && (
              <p className="text-xs font-semibold tracking-wider text-[var(--color-accent-primary-hover)] uppercase">
                {eyebrow}
              </p>
            )}
            <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
            {description && (
              <p className="max-w-2xl text-sm text-[var(--color-text-secondary)] sm:text-base">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </Container>
    </header>
  );
}

export interface PageSectionProps {
  id?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  headingBackdrop?: 'none' | 'veil';
  children: ReactNode;
  className?: string;
}

export function PageSection({
  id,
  title,
  description,
  actions,
  headingBackdrop = 'none',
  children,
  className,
}: PageSectionProps) {
  const headingId = title && id ? `${id}-heading` : undefined;
  const hasHeadingVeil = headingBackdrop === 'veil';

  return (
    <section id={id} aria-labelledby={headingId} className={cn('py-4 sm:py-6', className)}>
      <Container className="space-y-4">
        {(title || actions) && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className={cn(hasHeadingVeil && 'cb-section-heading-veil')}>
              {title && (
                <h2 id={headingId} className="text-xl font-semibold sm:text-2xl">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{description}</p>
              )}
            </div>
            {actions && (
              <div
                className={cn(
                  'flex shrink-0 items-center gap-2',
                  hasHeadingVeil && 'cb-section-action-veil',
                )}
              >
                {actions}
              </div>
            )}
          </div>
        )}
        {children}
      </Container>
    </section>
  );
}
