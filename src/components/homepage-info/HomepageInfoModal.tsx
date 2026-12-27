import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useOverlayBehavior } from '@/hooks/useOverlayBehavior';
import { cn } from '@/utils/cn';
import { ParchmentOrnamentalBorder } from './ParchmentFrame';
import { WelcomeAboutPage, WelcomeGuidePage, type HomepageInfoPage } from './WelcomePagesContent';
import './homepageInfo.css';

export type ParchmentMotionState = 'closed' | 'preparing' | 'opening' | 'open' | 'closing';

export const PARCHMENT_UNROLL_DURATION_MS = 640;
export const PARCHMENT_ROLLUP_DURATION_MS = 440;

export interface HomepageInfoModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Two-page vintage parchment modal (~80% viewport) for Cooking Buddy's Welcome & Information
 * experience:
 * - Stationary top roller with GPU-composited downward unfolding sheet + traveling bottom roller.
 * - Reverse roll-up dismissal on Close button, Escape key, or backdrop click.
 * - Reduced-motion safe: opens and closes cleanly without rolling movement.
 * - Rapid-dismissal safe: cancels pending timers/rAFs cleanly and releases body scroll lock.
 */
export function HomepageInfoModal({ isOpen, onClose }: HomepageInfoModalProps) {
  const [motionState, setMotionState] = useState<ParchmentMotionState>(() =>
    isOpen ? (prefersReducedMotionNow() ? 'open' : 'preparing') : 'closed',
  );
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [activePage, setActivePage] = useState<HomepageInfoPage>(1);

  // Adjust open/close motion state cleanly when `isOpen` changes (no synchronous setState in effect)
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setActivePage(1);
      setMotionState(prefersReducedMotionNow() ? 'open' : 'preparing');
    } else if (motionState !== 'closed') {
      setMotionState(
        prefersReducedMotionNow() || motionState === 'preparing' ? 'closed' : 'closing',
      );
    }
  }

  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafOneRef = useRef<number | null>(null);
  const rafTwoRef = useRef<number | null>(null);

  const clearScheduledTransitions = useCallback(() => {
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafOneRef.current !== null) {
      cancelAnimationFrame(rafOneRef.current);
      rafOneRef.current = null;
    }
    if (rafTwoRef.current !== null) {
      cancelAnimationFrame(rafTwoRef.current);
      rafTwoRef.current = null;
    }
  }, []);

  // Schedule asynchronous rAF / timeout transitions cleanly without leaking handles
  useEffect(() => {
    clearScheduledTransitions();

    if (motionState === 'preparing') {
      // Double requestAnimationFrame guarantees Chromium & WebKit paint the rolled-up initial frame
      // before transitioning down to translate3d(0, 0, 0).
      rafOneRef.current = requestAnimationFrame(() => {
        rafOneRef.current = null;
        rafTwoRef.current = requestAnimationFrame(() => {
          rafTwoRef.current = null;
          setMotionState('opening');
        });
      });
      return clearScheduledTransitions;
    }

    if (motionState === 'opening') {
      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null;
        setMotionState('open');
      }, PARCHMENT_UNROLL_DURATION_MS);
      return clearScheduledTransitions;
    }

    if (motionState === 'closing') {
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        setMotionState('closed');
      }, PARCHMENT_ROLLUP_DURATION_MS);
      return clearScheduledTransitions;
    }

    return clearScheduledTransitions;
  }, [motionState, clearScheduledTransitions]);

  // Reset independent scroll container back to top whenever switching pages
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activePage]);

  const isRendered = motionState !== 'closed';

  // Lock background scroll, trap focus, handle Escape, and restore prior focus cleanly on close
  useOverlayBehavior({
    isOpen: isRendered,
    containerRef: dialogRef,
    onClose,
  });

  if (!isRendered) {
    return null;
  }

  return (
    <div
      data-testid="homepage-info-backdrop"
      data-motion-state={motionState}
      className="cb-parchment-backdrop"
      role="presentation"
    >
      <div
        aria-hidden="true"
        data-testid="homepage-info-scrim"
        onClick={onClose}
        className="fixed inset-0"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="homepage-info-title"
        tabIndex={-1}
        data-testid="homepage-info-dialog"
        data-active-page={activePage}
        className="cb-parchment-stage z-[1] outline-none"
      >
        {/* Stationary top parchment roller */}
        <div
          aria-hidden="true"
          data-testid="parchment-roller-top"
          className="cb-parchment-roller cb-parchment-roller--top"
        />

        {/* Static clip frame beneath top roller */}
        <div className="cb-parchment-clip">
          {/* Atomic GPU-composited unfolding parchment sheet + attached traveling bottom roller */}
          <div data-testid="parchment-sheet-assembly" className="cb-parchment-sheet-assembly">
            <div className="cb-parchment-paper">
              <ParchmentOrnamentalBorder />

              {/* Top-right subtle close button seated inside ornamental margin */}
              <div className="relative z-[3] flex shrink-0 items-center justify-between px-6 pt-5 pb-1 sm:px-9 sm:pt-7">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-[#8E6521] uppercase">
                  Page {activePage} of 2
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close information panel"
                  data-testid="homepage-info-close-button"
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#B0822D]/45 bg-[#FFFDF7]/90 text-[#5B3D24] shadow-[0_1px_2px_rgba(45,30,23,0.08)] transition-colors duration-[var(--motion-fast)] hover:border-[#B0822D] hover:bg-[#F7E9CE] hover:text-[#3A2618]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Independently scrollable page content */}
              <div
                ref={scrollBodyRef}
                data-testid="parchment-scroll-body"
                data-page={activePage}
                role="region"
                aria-label={
                  activePage === 1 ? 'Quick Kitchen Guide content' : 'About Cooking Buddy content'
                }
                className="cb-parchment-scroll-body px-6 py-2 sm:px-10 sm:py-3"
              >
                {activePage === 1 ? <WelcomeGuidePage /> : <WelcomeAboutPage />}
              </div>

              {/* Pinned parchment footer seated cleanly inside the antique-gold ornamental frame */}
              <div className="relative z-[3] mx-5 mb-5 flex shrink-0 items-center justify-between gap-2 border-t border-[#B0822D]/30 pt-2.5 pb-1 sm:mx-9 sm:mb-7 sm:pt-3">
                {/* Page selector dots + Previous button */}
                <div className="flex shrink-0 items-center">
                  {activePage === 2 ? (
                    <button
                      type="button"
                      onClick={() => setActivePage(1)}
                      data-testid="parchment-prev-button"
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[#B0822D]/55 bg-[#FFFDF7]/90 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[#5B3D24] transition-colors duration-[var(--motion-fast)] hover:bg-[#F6E6C6] sm:min-h-10 sm:px-3.5 sm:text-sm"
                    >
                      <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="sm:hidden">Guide</span>
                      <span className="hidden sm:inline">Quick Guide</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      data-testid="parchment-dismiss-secondary"
                      className="inline-flex min-h-9 cursor-pointer items-center rounded-[var(--radius-pill)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[#6B4F3B] transition-colors duration-[var(--motion-fast)] hover:bg-[#F4E3C2]/70 hover:text-[#3A2618] sm:min-h-10 sm:px-3 sm:text-sm"
                    >
                      Close
                    </button>
                  )}
                </div>

                {/* Centered page indicator buttons */}
                <div
                  className="flex shrink-0 items-center gap-1.5"
                  role="tablist"
                  aria-label="Information pages"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePage === 1}
                    aria-label="Page 1: Quick Kitchen Guide"
                    data-testid="parchment-tab-1"
                    onClick={() => setActivePage(1)}
                    className={cn(
                      'h-2.5 cursor-pointer rounded-full transition-all duration-[var(--motion-fast)]',
                      activePage === 1
                        ? 'w-6 bg-[#B0822D]'
                        : 'w-2.5 bg-[#B0822D]/35 hover:bg-[#B0822D]/60',
                    )}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePage === 2}
                    aria-label="Page 2: About Cooking Buddy"
                    data-testid="parchment-tab-2"
                    onClick={() => setActivePage(2)}
                    className={cn(
                      'h-2.5 cursor-pointer rounded-full transition-all duration-[var(--motion-fast)]',
                      activePage === 2
                        ? 'w-6 bg-[#B0822D]'
                        : 'w-2.5 bg-[#B0822D]/35 hover:bg-[#B0822D]/60',
                    )}
                  />
                </div>

                {/* Right primary action: Next on Page 1, Start Cooking on Page 2 */}
                <div className="flex shrink-0 items-center">
                  {activePage === 1 ? (
                    <button
                      type="button"
                      onClick={() => setActivePage(2)}
                      data-testid="parchment-next-button"
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-accent-primary)] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-[0_2px_6px_rgba(176,72,22,0.22)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--color-accent-primary-hover)] sm:min-h-10 sm:px-4 sm:text-sm"
                    >
                      <span className="sm:hidden">About</span>
                      <span className="hidden sm:inline">About Cooking Buddy</span>
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      data-testid="parchment-start-cooking-button"
                      className="inline-flex min-h-9 cursor-pointer items-center rounded-[var(--radius-pill)] bg-[var(--color-accent-primary)] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-[0_2px_6px_rgba(176,72,22,0.22)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--color-accent-primary-hover)] sm:min-h-10 sm:px-4 sm:text-sm"
                    >
                      Start Cooking
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Traveling bottom parchment roller moving in lockstep with unfolding sheet */}
            <div
              aria-hidden="true"
              data-testid="parchment-roller-bottom"
              className="cb-parchment-roller cb-parchment-roller--bottom"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
