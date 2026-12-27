import { Suspense, useCallback, useState } from 'react';
import { Link, Outlet, ScrollRestoration, useMatch } from 'react-router';
import { Home } from 'lucide-react';
import { BrandLogo, LoadingFallback, OfflineBanner, SkipLink } from '@/components/common';
import { HomepageInfoExperience } from '@/components/homepage-info';
import {
  ActiveCookingSessionBar,
  DesktopTopNav,
  MobileBottomNav,
  ProfileSettingsButton,
} from '@/components/navigation';
import { OpeningExperience } from '@/components/opening';
import { Container } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import { useActiveCookingSession } from '@/hooks/useActiveCookingSession';
import { cn } from '@/utils/cn';

const COOKING_STUDIO_OFFLINE_MESSAGE = "You're offline — your cooking session is saved locally.";

/**
 * Responsive V1.0 application shell (Blueprint §3, §4.1):
 * - >=640px: horizontal top navigation + top-right Profile icon opening Settings
 * - <640px: compact brand header + top-right Profile icon + fixed bottom navigation
 * - Persistent full-width Active Cooking Session bottom bar when an active session exists outside Cooking Studio
 * - Global offline banner and responsive bottom clearance
 */
export function RootLayout() {
  const isExploreRoute = Boolean(useMatch({ path: ROUTES.EXPLORE, end: true }));
  const isCookingStudio = Boolean(useMatch(ROUTES.COOKING_STUDIO));
  const activeCookingSession = useActiveCookingSession();
  const showActiveCookingBar = !isCookingStudio && activeCookingSession !== null;
  const [openingCompleted, setOpeningCompleted] = useState(false);

  const handleOpeningComplete = useCallback(() => {
    setOpeningCompleted(true);
  }, []);

  const mainBottomPadding = isCookingStudio
    ? 'flex-1 pb-24 sm:pb-8'
    : showActiveCookingBar
      ? 'flex-1 pb-[calc(var(--mobile-nav-height)+var(--active-cooking-bar-height)+env(safe-area-inset-bottom,0px)+1.5rem)] sm:pb-[calc(var(--active-cooking-bar-height)+env(safe-area-inset-bottom,0px)+1.5rem)]'
      : 'flex-1 pb-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom,0px)+1rem)] sm:pb-8';

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <div
        aria-hidden="true"
        role="presentation"
        data-testid="culinary-background-backdrop"
        data-backdrop-tone={isCookingStudio ? 'subdued' : 'default'}
        className="cb-culinary-backdrop"
      />
      <OpeningExperience onComplete={handleOpeningComplete} />
      {isExploreRoute && (
        <HomepageInfoExperience
          openingCompleted={openingCompleted}
          hasActiveCookingBar={showActiveCookingBar}
        />
      )}
      <SkipLink />

      <header className="sticky top-0 z-[var(--z-nav)] border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]/95 backdrop-blur-sm">
        <Container className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 sm:py-2.5">
          <Link
            to={ROUTES.EXPLORE}
            className="order-1 inline-flex min-h-11 min-w-11 shrink-0 items-center rounded-[var(--radius-sm)] no-underline"
          >
            <BrandLogo variant="nav" />
          </Link>

          <div className="order-3 hidden w-full min-w-0 sm:block lg:order-2 lg:w-auto">
            <DesktopTopNav />
          </div>

          <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
            {isCookingStudio && (
              <Link
                to={ROUTES.EXPLORE}
                aria-label="Home"
                title="Home"
                data-testid="cooking-studio-mobile-home-button"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] no-underline transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] sm:hidden"
              >
                <Home className="h-5 w-5" aria-hidden="true" />
              </Link>
            )}
            <ProfileSettingsButton />
          </div>
        </Container>
      </header>

      <OfflineBanner message={isCookingStudio ? COOKING_STUDIO_OFFLINE_MESSAGE : undefined} />

      <main id="main-content" className={cn('relative z-[1]', mainBottomPadding)}>
        <Suspense fallback={<LoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>

      {!isCookingStudio && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-nav)] flex flex-col gap-2 sm:gap-0">
          {showActiveCookingBar && activeCookingSession && (
            <ActiveCookingSessionBar session={activeCookingSession} />
          )}
          <MobileBottomNav className="static inset-x-auto bottom-auto" />
        </div>
      )}
      <ScrollRestoration />
    </div>
  );
}
