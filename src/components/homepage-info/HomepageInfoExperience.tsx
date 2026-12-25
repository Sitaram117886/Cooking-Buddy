import { useCallback, useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/utils/cn';
import { hasSeenWelcomeInfo, markWelcomeInfoSeen } from '@/utils/welcomeStorage';
import { HomepageInfoModal } from './HomepageInfoModal';

export interface HomepageInfoExperienceProps {
  /** True once `OpeningExperience` has finished, been skipped, or bypassed. */
  readonly openingCompleted: boolean;
  /** True when the global Active Cooking Session Bar is currently visible. */
  readonly hasActiveCookingBar: boolean;
}

/**
 * Homepage-only controller for Cooking Buddy's Welcome & Information Experience:
 * - Automatically opens the two-page vintage parchment once on a visitor's first-ever
 *   homepage visit immediately after `OpeningExperience` completes (including Skip,
 *   Escape, and reduced-motion bypass).
 * - Persists completion in localStorage (`cb_welcome_info_seen_v1`), cleared on Reset All Data.
 * - Keeps a fixed bottom-right `ⓘ` button accessible on the homepage, dynamically clearing
 *   both the mobile bottom navigation and the Active Cooking Session Bar.
 */
export function HomepageInfoExperience({
  openingCompleted,
  hasActiveCookingBar,
}: HomepageInfoExperienceProps) {
  const [isOpen, setIsOpen] = useState<boolean>(() => openingCompleted && !hasSeenWelcomeInfo());
  const [prevOpeningCompleted, setPrevOpeningCompleted] = useState(openingCompleted);

  // Trigger first-visit automatic welcome immediately when OpeningExperience completes
  if (openingCompleted !== prevOpeningCompleted) {
    setPrevOpeningCompleted(openingCompleted);
    if (openingCompleted && !hasSeenWelcomeInfo()) {
      setIsOpen(true);
    }
  }

  // Persist seen flag safely inside an effect (StrictMode-safe, no side effects in render)
  useEffect(() => {
    if (isOpen) {
      markWelcomeInfoSeen();
    }
  }, [isOpen]);

  const handleOpen = useCallback(() => {
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Dynamically position bottom-right `ⓘ` pill above MobileBottomNav and/or ActiveCookingSessionBar
  const triggerPositionClasses = hasActiveCookingBar
    ? 'right-4 bottom-[calc(var(--mobile-nav-height)+var(--active-cooking-bar-height)+env(safe-area-inset-bottom,0px)+1.25rem)] sm:right-6 sm:bottom-[calc(var(--active-cooking-bar-height)+env(safe-area-inset-bottom,0px)+1rem)]'
    : 'right-4 bottom-[calc(var(--mobile-nav-height)+env(safe-area-inset-bottom,0px)+0.75rem)] sm:right-6 sm:bottom-6';

  return (
    <>
      {openingCompleted && (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="About Cooking Buddy and Quick Guide"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          title="Cooking Buddy Guide & About"
          data-testid="homepage-info-trigger"
          data-active-bar-clearance={hasActiveCookingBar ? 'true' : 'false'}
          className={cn(
            'fixed z-[var(--z-nav)] inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#B0822D]/60 bg-[#FFFDF7]/95 text-[#7F5618] shadow-[0_4px_14px_rgba(45,30,23,0.16),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-sm transition-all duration-[var(--motion-fast)] ease-[var(--motion-ease-organic)] hover:-translate-y-0.5 hover:border-[#B0822D] hover:bg-[#FAF0DC] hover:text-[#4D300B] hover:shadow-[0_6px_18px_rgba(45,30,23,0.2)] active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
            triggerPositionClasses,
          )}
        >
          <Info className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <HomepageInfoModal isOpen={isOpen} onClose={handleClose} />
    </>
  );
}
