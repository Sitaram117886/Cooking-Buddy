import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useMediaQuery } from './useMediaQuery';
import { MOBILE_VIEWPORT_MEDIA_QUERY, useVisualViewport } from './useVisualViewport';

export interface UseMobileSearchFocusOptions {
  /** Ref to the container wrapping the search input (used to position near top & measure bottom). */
  readonly containerRef: RefObject<HTMLElement | null>;
  /** Whether suggestions/results are currently visible below the input. */
  readonly isSuggestionsOpen?: boolean;
  /** Enables mobile focus positioning (defaults to true). */
  readonly enabled?: boolean;
  /** Minimum dynamic max-height for mobile suggestions when space allows (defaults to 120px). */
  readonly minSuggestionHeight?: number;
  /** Upper bound for dynamic mobile suggestion max-height (defaults to 420px). */
  readonly maxSuggestionHeight?: number;
  /** Bottom clearance above keyboard/viewport edge in px (defaults to 16px). */
  readonly bottomOffsetPx?: number;
}

export interface UseMobileSearchFocusResult {
  readonly isMobile: boolean;
  readonly isFocused: boolean;
  /** Dynamic maxHeight in px for mobile (<640px) suggestion containers, or undefined on desktop/unfocused. */
  readonly suggestionMaxHeight: number | undefined;
  readonly handleFocus: () => void;
  readonly handleBlur: () => void;
}

const TOP_BREATHING_GAP_PX = 12;
const KEYBOARD_SETTLE_WINDOW_MS = 700;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findOverlayScrollContainer(element: HTMLElement): HTMLElement | null {
  const dialog = element.closest('[role="dialog"]');
  if (!dialog) {
    return null;
  }

  let current = element.parentElement;
  while (current && current !== dialog) {
    if (current.dataset.overlayScrollBody === 'true') {
      return current;
    }
    const style = window.getComputedStyle(current);
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function getStickyHeaderBottom(): number {
  if (typeof document === 'undefined') return 0;
  const header = document.querySelector('header');
  if (!header) return 0;
  const rect = header.getBoundingClientRect();
  if (rect.height > 0 && rect.top <= 4 && rect.bottom > 0) {
    return Math.round(rect.bottom);
  }
  return 0;
}

function safeScrollTo(target: Window | HTMLElement, top: number, behavior: ScrollBehavior): void {
  const clampedTop = Math.max(0, Math.round(top));
  if (typeof target.scrollTo === 'function') {
    try {
      target.scrollTo({ top: clampedTop, behavior });
      return;
    } catch {
      // Fallback for jsdom or older browsers lacking ScrollToOptions
    }
  }
  if (target instanceof HTMLElement) {
    target.scrollTop = clampedTop;
  }
}

/**
 * Strictly mobile-only (<640px) focus positioning & dynamic suggestion-height manager
 * for search and autocomplete controls (Unit 3 Requirement D).
 *
 * - Inactive on tablet/desktop (>=640px): performs zero scrolling and returns `undefined` maxHeight.
 * - Positions focused search input near the top of the page (below sticky header) or enclosing
 *   overlay scroll body once per focus session — never jumps on individual keystrokes.
 * - Uses Visual Viewport API when available (with graceful fallback) to maximize visible
 *   suggestions above the native mobile keyboard without hardcoding keyboard height.
 */
export function useMobileSearchFocus({
  containerRef,
  isSuggestionsOpen = false,
  enabled = true,
  minSuggestionHeight = 120,
  maxSuggestionHeight = 420,
  bottomOffsetPx = 16,
}: UseMobileSearchFocusOptions): UseMobileSearchFocusResult {
  const isMobile = useMediaQuery(MOBILE_VIEWPORT_MEDIA_QUERY, false);
  const active = isMobile && enabled;

  const [isFocused, setIsFocused] = useState(false);
  const [measuredMaxHeight, setMeasuredMaxHeight] = useState<number | undefined>(undefined);

  const hasPositionedRef = useRef(false);
  const hasKeyboardSettledRef = useRef(false);
  const focusedAtRef = useRef(0);

  const viewport = useVisualViewport(active && isFocused);

  const positionFieldNearTop = useCallback(
    (behavior: ScrollBehavior, onlyIfDrifted: boolean) => {
      if (!active || typeof window === 'undefined') return;
      const el = containerRef.current;
      if (!el) return;

      const elRect = el.getBoundingClientRect();
      const overlayScroller = findOverlayScrollContainer(el);

      if (overlayScroller) {
        const scrollerRect = overlayScroller.getBoundingClientRect();
        const targetTop = scrollerRect.top + TOP_BREATHING_GAP_PX;
        const delta = elRect.top - targetTop;
        if (onlyIfDrifted && delta >= -8 && delta <= 48) {
          return;
        }
        if (Math.abs(delta) > 6) {
          safeScrollTo(overlayScroller, overlayScroller.scrollTop + delta, behavior);
        }
        return;
      }

      const headerBottom = getStickyHeaderBottom();
      const targetTop = headerBottom + TOP_BREATHING_GAP_PX;
      const delta = elRect.top - targetTop;

      if (onlyIfDrifted && delta >= -8 && delta <= 48) {
        return;
      }
      if (Math.abs(delta) > 6) {
        safeScrollTo(window, window.scrollY + delta, behavior);
      }
    },
    [active, containerRef],
  );

  const computeSuggestionHeight = useCallback((): number | undefined => {
    if (!active || !isFocused || typeof window === 'undefined') {
      return undefined;
    }
    const el = containerRef.current;
    if (!el) return undefined;

    const elRect = el.getBoundingClientRect();
    const overlayScroller = findOverlayScrollContainer(el);

    const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;

    let effectiveBottom = visibleBottom;
    if (overlayScroller) {
      const scrollerRect = overlayScroller.getBoundingClientRect();
      if (scrollerRect.bottom > 0) {
        effectiveBottom = Math.min(visibleBottom, scrollerRect.bottom);
      }
    }

    let available = Math.floor(effectiveBottom - elRect.bottom - bottomOffsetPx);

    // Graceful fallback when Visual Viewport API is unavailable: keep suggestion list
    // compact and internally scrollable so it remains reachable above an undetected OS keyboard.
    if (viewport && !viewport.hasVisualViewport) {
      const fallbackCap = Math.floor(window.innerHeight * 0.45);
      available = Math.min(available, fallbackCap);
    }

    if (available <= 0) {
      return minSuggestionHeight;
    }

    const bounded = Math.min(available, maxSuggestionHeight);
    if (bounded < minSuggestionHeight) {
      return Math.max(88, bounded);
    }
    return bounded;
  }, [
    active,
    isFocused,
    containerRef,
    viewport,
    bottomOffsetPx,
    minSuggestionHeight,
    maxSuggestionHeight,
  ]);

  // Recompute available height when viewport changes or suggestion panel opens,
  // and perform at most one keyboard-open settle alignment within the focus window.
  useEffect(() => {
    if (!active || !isFocused || typeof window === 'undefined') {
      return;
    }

    let rafId: number | null = null;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      if (
        viewport?.isKeyboardOpen &&
        !hasKeyboardSettledRef.current &&
        Date.now() - focusedAtRef.current <= KEYBOARD_SETTLE_WINDOW_MS
      ) {
        hasKeyboardSettledRef.current = true;
        positionFieldNearTop('auto', true);
      }

      const nextHeight = computeSuggestionHeight();
      setMeasuredMaxHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    active,
    isFocused,
    isSuggestionsOpen,
    viewport,
    positionFieldNearTop,
    computeSuggestionHeight,
  ]);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
    if (!active || typeof window === 'undefined') {
      return;
    }

    if (!hasPositionedRef.current) {
      hasPositionedRef.current = true;
      hasKeyboardSettledRef.current = false;
      focusedAtRef.current = Date.now();
      const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
      window.requestAnimationFrame(() => {
        positionFieldNearTop(behavior, false);
        const nextHeight = computeSuggestionHeight();
        setMeasuredMaxHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      });
    }
  }, [active, positionFieldNearTop, computeSuggestionHeight]);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    hasPositionedRef.current = false;
    hasKeyboardSettledRef.current = false;
    setMeasuredMaxHeight(undefined);
  }, []);

  return {
    isMobile,
    isFocused,
    suggestionMaxHeight: active && isFocused ? measuredMaxHeight : undefined,
    handleFocus,
    handleBlur,
  };
}
