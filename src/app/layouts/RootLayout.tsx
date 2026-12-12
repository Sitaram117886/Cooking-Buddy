import { Suspense } from 'react';
import { Link, Outlet, ScrollRestoration, useMatch } from 'react-router';
import { LoadingFallback, OfflineBanner, SkipLink } from '@/components/common';
import { DesktopTopNav, MobileBottomNav, ProfileSettingsButton } from '@/components/navigation';
import { Container } from '@/components/ui';
import { APP_NAME, APP_TAGLINE } from '@/constants/app';
import { ROUTES } from '@/constants/routes';

const COOKING_STUDIO_OFFLINE_MESSAGE = "You're offline — your cooking session is saved locally.";

/**
 * Responsive V1.0 application shell (Blueprint §3, §4.1):
 * - >=640px: horizontal top navigation + top-right Profile icon opening Settings
 * - <640px: compact brand header + top-right Profile icon + fixed bottom navigation
 * - Global offline banner and mobile bottom clearance
 */
export function RootLayout() {
  const isCookingStudio = Boolean(useMatch(ROUTES.COOKING_STUDIO));

  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />

      <header className="sticky top-0 z-[var(--z-nav)] border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]/95 backdrop-blur-sm">
        <Container className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 sm:py-3 lg:flex-nowrap">
          <Link
            to={ROUTES.EXPLORE}
            className="order-1 flex min-h-11 shrink-0 items-center gap-2.5 rounded-[var(--radius-sm)] text-[var(--color-text-primary)] no-underline"
          >
            <span className="font-[family-name:var(--font-heading)] text-xl font-bold tracking-tight sm:text-2xl">
              {APP_NAME}
            </span>
            <span className="hidden text-xs text-[var(--color-text-muted)] xl:inline">
              {APP_TAGLINE}
            </span>
          </Link>

          <div className="order-3 hidden w-full min-w-0 sm:block lg:order-2 lg:w-auto">
            <DesktopTopNav />
          </div>

          <div className="order-2 flex shrink-0 items-center lg:order-3">
            <ProfileSettingsButton />
          </div>
        </Container>
      </header>

      <OfflineBanner message={isCookingStudio ? COOKING_STUDIO_OFFLINE_MESSAGE : undefined} />

      <main
        id="main-content"
        className={
          isCookingStudio
            ? 'flex-1 pb-24 sm:pb-8'
            : 'flex-1 pb-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom,0px)+1rem)] sm:pb-8'
        }
      >
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>

      {!isCookingStudio && <MobileBottomNav />}
      <ScrollRestoration />
    </div>
  );
}
