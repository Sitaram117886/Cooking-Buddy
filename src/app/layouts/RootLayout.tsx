import { Suspense } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { Settings } from 'lucide-react';
import { LoadingFallback, SkipLink } from '@/components/common';
import { Container } from '@/components/ui';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';
import { PRIMARY_NAV_DESTINATIONS, ROUTES } from '@/constants/routes';
import { cn } from '@/utils/cn';

/**
 * Minimal Stage 1 root layout to support client-side routing verification.
 * Full responsive desktop top navigation and mobile fixed bottom navigation
 * are implemented in Stage 3 (Shared UI & Shell).
 */
export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />

      <header className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]/90 backdrop-blur-xs">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-3.5">
          <Link
            to={ROUTES.EXPLORE}
            className="flex items-baseline gap-2.5 text-[var(--color-text-primary)] no-underline"
          >
            <span className="font-[family-name:var(--font-heading)] text-xl font-bold tracking-tight">
              {APP_NAME}
            </span>
            <span className="hidden text-xs text-[var(--color-text-muted)] sm:inline">
              {APP_TAGLINE}
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5">
            {PRIMARY_NAV_DESTINATIONS.map((destination) => (
              <NavLink
                key={destination.id}
                to={destination.path}
                end={destination.path === ROUTES.EXPLORE}
                className={({ isActive }) =>
                  cn(
                    'rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium transition-colors duration-[var(--motion-fast)]',
                    isActive
                      ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
                  )
                }
              >
                {destination.label}
              </NavLink>
            ))}

            <NavLink
              to={ROUTES.SETTINGS}
              aria-label="Settings"
              className={({ isActive }) =>
                cn(
                  'ml-1 inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] p-2 transition-colors duration-[var(--motion-fast)]',
                  isActive
                    ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                    : 'bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]',
                )
              }
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          </nav>
        </Container>
      </header>

      <main id="main-content" className="flex-1">
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>

      <ScrollRestoration />
    </div>
  );
}
