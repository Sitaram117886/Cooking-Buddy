import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common';
import { Container } from '@/components/ui';
import { ROUTES } from '@/constants/routes';

export interface SettingsSubpageLayoutProps {
  readonly title: string;
  readonly description: string;
  readonly eyebrow?: string;
  readonly children: ReactNode;
}

/**
 * Shared vertical Settings subpage shell (Blueprint §3; S9-UI-3):
 * - Consistent Back to Settings navigation link.
 * - Full-width single-column vertical sections aligned to the shared Settings container width.
 */
export function SettingsSubpageLayout({
  title,
  description,
  eyebrow = 'Settings',
  children,
}: SettingsSubpageLayoutProps) {
  return (
    <div className="pb-10">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />

      <Container className="space-y-6 pt-6 sm:pt-8">
        <div>
          <Link
            to={ROUTES.SETTINGS}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--color-link-text)] no-underline transition-colors hover:text-[var(--color-link-text-hover)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Settings</span>
          </Link>
        </div>

        <div className="w-full space-y-6" data-testid="settings-subpage-content">
          {children}
        </div>
      </Container>
    </div>
  );
}
