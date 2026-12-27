import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { cn } from '@/utils/cn';
import { CulinaryReel } from './CulinaryReel';
import { OpeningStage } from './OpeningStage';
import { preloadOpeningAssets } from './openingAssets';
import {
  evaluateOpeningEligibility,
  isDocumentActiveAndVisible,
  markOpeningHandledInDocument,
  prefersReducedMotion,
} from './openingSession';

export type OpeningPhase = 'pending' | 'reel' | 'mascot' | 'logo' | 'reveal' | 'dismissing';

export interface OpeningExperienceProps {
  /**
   * Invoked strictly once per lifecycle as soon as the Opening Experience is no longer active
   * (natural 6s completion, Skip button, Escape key, wall-clock expiration, or immediate
   * non-playback such as `prefers-reduced-motion` or deep-link entry).
   */
  readonly onComplete?: () => void;
}

export const OPENING_TOTAL_DURATION_MS = 6000;
const OPENING_MASCOT_PHASE_MS = 1800;
const OPENING_LOGO_PHASE_MS = 3100;
const OPENING_REVEAL_PHASE_MS = 4500;
const OPENING_NON_INTERACTIVE_MS = 5450;
const OPENING_DISMISS_FADE_MS = 240;

/**
 * Self-contained 6-second branded Opening Experience for Cooking Buddy V1.0.
 *
 * Lifecycle rules:
 * - Plays on fresh visits to `/` AND genuine browser refreshes at `/`.
 * - Never replays during internal SPA navigation, after deep-link entry, or on tab refocus.
 * - Activation-gated: never starts CSS animations, consumes timers, or marks playback handled
 *   while the browser is speculatively prerendering (`document.prerendering`) or loading in a
 *   hidden background tab. Starts cleanly from `0.0s` upon genuine visible activation.
 * - Skips completely when `prefers-reduced-motion: reduce` is enabled.
 * - Supports subtle bottom-right Skip button and Escape key dismissal.
 */
export function OpeningExperience({ onComplete }: OpeningExperienceProps = {}) {
  const { pathname } = useLocation();
  const [isVisible, setIsVisible] = useState<boolean>(() => evaluateOpeningEligibility(pathname));
  const [hasStarted, setHasStarted] = useState<boolean>(
    () => evaluateOpeningEligibility(pathname) && isDocumentActiveAndVisible(),
  );
  const [phase, setPhase] = useState<OpeningPhase>(() =>
    evaluateOpeningEligibility(pathname) && isDocumentActiveAndVisible() ? 'reel' : 'pending',
  );
  const [isInteractive, setIsInteractive] = useState(true);
  const [isDismissing, setIsDismissing] = useState(false);

  const startedAtRef = useRef<number>(0);
  const dismissingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasNotifiedCompleteRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const notifyCompleteOnce = useCallback(() => {
    if (hasNotifiedCompleteRef.current) {
      return;
    }
    hasNotifiedCompleteRef.current = true;
    onCompleteRef.current?.();
  }, []);

  const dismissNow = useCallback(() => {
    if (dismissingRef.current) {
      return;
    }
    dismissingRef.current = true;
    markOpeningHandledInDocument();
    setIsDismissing(true);
    setIsInteractive(false);
    setPhase('dismissing');
    dismissTimerRef.current = setTimeout(() => {
      setIsVisible(false);
    }, OPENING_DISMISS_FADE_MS);
  }, []);

  // Mark non-eligible entries handled and emit single-fire completion once overlay is no longer visible
  useEffect(() => {
    if (!isVisible) {
      markOpeningHandledInDocument();
      notifyCompleteOnce();
    }
  }, [isVisible, notifyCompleteOnce]);

  // Wait for genuine document activation & visibility before launching animations/timers
  useEffect(() => {
    if (!isVisible || hasStarted) {
      return;
    }

    const tryActivate = () => {
      if (!isDocumentActiveAndVisible()) {
        return;
      }
      if (prefersReducedMotion()) {
        markOpeningHandledInDocument();
        setIsVisible(false);
        return;
      }
      markOpeningHandledInDocument();
      setHasStarted(true);
      setPhase('reel');
    };

    tryActivate();

    const doc = document as Document & {
      addEventListener: Document['addEventListener'];
      removeEventListener: Document['removeEventListener'];
    };
    doc.addEventListener('prerenderingchange', tryActivate);
    document.addEventListener('visibilitychange', tryActivate);
    window.addEventListener('pageshow', tryActivate);

    return () => {
      doc.removeEventListener('prerenderingchange', tryActivate);
      document.removeEventListener('visibilitychange', tryActivate);
      window.removeEventListener('pageshow', tryActivate);
    };
  }, [hasStarted, isVisible]);

  // Run the 6-second phase clock strictly after visible activation
  useEffect(() => {
    if (!isVisible || !hasStarted) {
      return;
    }

    markOpeningHandledInDocument();
    startedAtRef.current = Date.now();
    const isWideViewport = typeof window !== 'undefined' && window.innerWidth >= 640;
    void preloadOpeningAssets(isWideViewport);

    const phaseTimers = [
      setTimeout(() => {
        if (!dismissingRef.current) setPhase('mascot');
      }, OPENING_MASCOT_PHASE_MS),
      setTimeout(() => {
        if (!dismissingRef.current) setPhase('logo');
      }, OPENING_LOGO_PHASE_MS),
      setTimeout(() => {
        if (!dismissingRef.current) setPhase('reveal');
      }, OPENING_REVEAL_PHASE_MS),
      setTimeout(() => {
        setIsInteractive(false);
      }, OPENING_NON_INTERACTIVE_MS),
      setTimeout(() => {
        setIsVisible(false);
      }, OPENING_TOTAL_DURATION_MS),
    ];

    const syncWithWallClock = () => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      const elapsed = Date.now() - startedAtRef.current;
      if (elapsed >= OPENING_TOTAL_DURATION_MS) {
        setIsInteractive(false);
        setIsVisible(false);
      } else if (elapsed >= OPENING_NON_INTERACTIVE_MS) {
        setIsInteractive(false);
      }
    };

    document.addEventListener('visibilitychange', syncWithWallClock);
    window.addEventListener('pageshow', syncWithWallClock);

    return () => {
      for (const timer of phaseTimers) {
        clearTimeout(timer);
      }
      document.removeEventListener('visibilitychange', syncWithWallClock);
      window.removeEventListener('pageshow', syncWithWallClock);
    };
  }, [hasStarted, isVisible]);

  // Global Escape dismissal and cleanup of dismiss fade timer
  useEffect(() => {
    if (!isVisible) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissNow();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [dismissNow, isVisible]);

  if (!isVisible) {
    return null;
  }

  return (
    <div
      data-testid="opening-experience"
      data-opening-phase={phase}
      data-opening-active={hasStarted ? 'true' : 'false'}
      data-interactive={isInteractive ? 'true' : 'false'}
      className={cn(
        'cb-opening-overlay fixed inset-0 z-[var(--z-opening)] flex items-center justify-center overflow-hidden bg-[image:var(--bg-canvas-gradient)]',
        hasStarted && !isDismissing && 'cb-opening-overlay--running',
        isDismissing && 'cb-opening-overlay--dismissing',
        !isInteractive && 'pointer-events-none',
      )}
    >
      <div aria-hidden="true" role="presentation" className="cb-opening-backdrop" />

      {hasStarted && (
        <div className="relative z-[1] flex h-full w-full items-center justify-center">
          <CulinaryReel />
          <OpeningStage />
        </div>
      )}

      {isInteractive && (
        <button
          type="button"
          onClick={dismissNow}
          data-testid="opening-skip-button"
          aria-label="Skip opening animation"
          className="fixed right-4 bottom-4 z-[2] inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]/85 px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] shadow-[0_1px_2px_rgba(45,30,23,0.06)] backdrop-blur-sm transition-colors duration-[var(--motion-fast)] hover:bg-[var(--color-surface-elevated)] hover:text-[var(--color-text-primary)] sm:right-6 sm:bottom-6 sm:text-sm"
        >
          Skip
        </button>
      )}
    </div>
  );
}
