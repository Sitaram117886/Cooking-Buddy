import { useCallback, useEffect, useRef } from 'react';

export type ScrollCardRevealState = 'visible' | 'hidden-below' | 'hidden-above';

export interface UseScrollCardRevealOptions {
  /**
   * Scope key representing the current list context (e.g. active Explore time bucket or Search
   * filterKey). When this key changes, every card resets cleanly so reused or newly filtered cards
   * in view appear immediately with zero stale hidden states.
   */
  readonly scopeKey?: string;
  /** Enables or disables scroll-reveal observation. Defaults to `true`. */
  readonly enabled?: boolean;
  /**
   * When `false`, defers observing until an active scroll-restoration pass finishes so cards
   * already in view at the restored scroll position start immediately visible with zero replay.
   */
  readonly ready?: boolean;
}

export interface UseScrollCardRevealResult {
  /** Ref callback to attach to each static outer `.cb-scroll-slot` wrapper element. */
  readonly registerCard: (element: HTMLElement | null) => (() => void) | void;
}

const ROW_BUCKET_PX = 28;
const DOWN_STAGGER_STEP_MS = 55;
const UP_STAGGER_STEP_MS = 45;
const MAX_STAGGER_MS = 220;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function groupElementsByVisualRow(
  items: ReadonlyArray<{ readonly el: HTMLElement; readonly top: number; readonly left: number }>,
): Array<Array<{ readonly el: HTMLElement; readonly top: number; readonly left: number }>> {
  const buckets = new Map<
    number,
    Array<{ readonly el: HTMLElement; readonly top: number; readonly left: number }>
  >();
  for (const item of items) {
    const rowKey = Math.round(item.top / ROW_BUCKET_PX);
    const list = buckets.get(rowKey);
    if (list) {
      list.push(item);
    } else {
      buckets.set(rowKey, [item]);
    }
  }
  const sortedRowKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  return sortedRowKeys.map((key) => {
    const row = buckets.get(key)!;
    row.sort((a, b) => a.left - b.left);
    return row;
  });
}

/**
 * Bidirectional GPU-composited scroll-reveal hook for recipe-card grids on Explore and Search.
 *
 * Key architectural guarantees:
 * - Observes untransformed `.cb-scroll-slot` wrappers (`rootMargin: '0px'`) while CSS animates the
 *   inner `.cb-scroll-card` child — eliminating transform-induced self-intersection dead-zones.
 * - Single shared `IntersectionObserver` per grid; zero React re-renders during scroll.
 * - Per-element initialization tracking (immune to split observer callbacks and rapid filter switches).
 * - Self-healing visibility invariant: any currently hidden card whose static slot intersects the
 *   viewport after filter/chunk/scroll settling is guaranteed to reveal cleanly — zero empty holes.
 * - Scrolling down: left-to-right staggered upward pop-in by actual visual column position.
 * - Scrolling up: reversed column order (right-to-left) downward exit & downward top re-entry.
 * - Respects `prefers-reduced-motion: reduce` and degrades safely without `IntersectionObserver`.
 */
export function useScrollCardReveal({
  scopeKey = 'default',
  enabled = true,
  ready = true,
}: UseScrollCardRevealOptions = {}): UseScrollCardRevealResult {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const elementsRef = useRef<Set<HTMLElement>>(new Set());
  const observedRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
  const initializedRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
  const pendingChunkElementsRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
  const activeScopeRef = useRef<string | null>(null);
  const isPrimedRef = useRef(false);
  const rafIdsRef = useRef<Set<number>>(new Set());
  const chunkSweepScheduledRef = useRef(false);

  const applyRevealState = useCallback(
    (el: HTMLElement, state: ScrollCardRevealState, delayMs: number, instant = false) => {
      el.dataset.reveal = state;
      el.style.setProperty(
        '--cb-reveal-delay',
        `${Math.max(0, Math.min(delayMs, MAX_STAGGER_MS))}ms`,
      );
      if (instant) {
        el.dataset.revealInstant = 'true';
      } else {
        delete el.dataset.revealInstant;
      }
    },
    [],
  );

  const cancelPendingRafs = useCallback(() => {
    if (typeof window === 'undefined') return;
    for (const id of rafIdsRef.current) {
      window.cancelAnimationFrame(id);
    }
    rafIdsRef.current.clear();
    chunkSweepScheduledRef.current = false;
  }, []);

  const scheduleRaf = useCallback((fn: () => void) => {
    if (typeof window === 'undefined') return;
    const id = window.requestAnimationFrame(() => {
      rafIdsRef.current.delete(id);
      fn();
    });
    rafIdsRef.current.add(id);
  }, []);

  // Safety sweep: inspect mounted elements directly from `elementsRef` (single source of truth)
  // so no hidden card whose static slot overlaps the viewport can ever remain invisible.
  const revealAnyHiddenInViewport = useCallback(() => {
    if (typeof window === 'undefined' || elementsRef.current.size === 0) {
      return;
    }
    const viewportHeight = window.innerHeight || 800;
    const toRevealBelow: Array<{ el: HTMLElement; top: number; left: number }> = [];
    const toRevealAbove: Array<{ el: HTMLElement; top: number; left: number }> = [];

    for (const el of Array.from(elementsRef.current)) {
      if (!el.isConnected) {
        elementsRef.current.delete(el);
        continue;
      }
      const current = el.dataset.reveal;
      if (current !== 'hidden-below' && current !== 'hidden-above') {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        continue;
      }
      if (rect.bottom > 0 && rect.top < viewportHeight) {
        if (current === 'hidden-above') {
          toRevealAbove.push({ el, top: rect.top, left: rect.left });
        } else {
          toRevealBelow.push({ el, top: rect.top, left: rect.left });
        }
      }
    }

    if (toRevealBelow.length > 0) {
      for (const row of groupElementsByVisualRow(toRevealBelow)) {
        row.forEach((item, colIdx) => {
          applyRevealState(item.el, 'visible', colIdx * DOWN_STAGGER_STEP_MS, false);
        });
      }
    }

    if (toRevealAbove.length > 0) {
      for (const row of groupElementsByVisualRow(toRevealAbove)) {
        const lastCol = row.length - 1;
        row.forEach((item, colIdx) => {
          applyRevealState(item.el, 'visible', (lastCol - colIdx) * UP_STAGGER_STEP_MS, false);
        });
      }
    }
  }, [applyRevealState]);

  // Two-frame post-chunk safety check so newly appended pagination cards already in view
  // always animate to `visible` even if observer delivery lags or is interrupted.
  const scheduleChunkSafetySweep = useCallback(() => {
    if (chunkSweepScheduledRef.current) {
      return;
    }
    chunkSweepScheduledRef.current = true;
    scheduleRaf(() => {
      scheduleRaf(() => {
        chunkSweepScheduledRef.current = false;
        revealAnyHiddenInViewport();
      });
    });
  }, [scheduleRaf, revealAnyHiddenInViewport]);

  useEffect(() => {
    const elements = elementsRef.current;
    // Prune any detached nodes from prior renders/tabs/filters
    for (const el of Array.from(elements)) {
      if (!el.isConnected) {
        elements.delete(el);
      }
    }

    cancelPendingRafs();
    observedRef.current = new WeakSet();
    initializedRef.current = new WeakSet();
    pendingChunkElementsRef.current = new WeakSet();
    activeScopeRef.current = scopeKey;
    isPrimedRef.current = false;

    // Always start every connected element visible before observation so reused DOM nodes across
    // filter switches never carry over a stale hidden state.
    for (const el of elements) {
      applyRevealState(el, 'visible', 0, true);
    }

    if (
      !enabled ||
      !ready ||
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    ) {
      return;
    }

    const handleEntries: IntersectionObserverCallback = (entries) => {
      const viewportHeight = window.innerHeight || 800;

      const enteringFromBelow: Array<{
        el: HTMLElement;
        top: number;
        left: number;
        needsPaintFrame: boolean;
      }> = [];
      const enteringFromAbove: Array<{ el: HTMLElement; top: number; left: number }> = [];
      const exitingBelow: Array<{ el: HTMLElement; top: number; left: number }> = [];
      const exitingAbove: HTMLElement[] = [];

      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const rect = entry.boundingClientRect;
        const rootBottom = entry.rootBounds ? entry.rootBounds.bottom : viewportHeight;
        const rootTop = entry.rootBounds ? entry.rootBounds.top : 0;
        const isFirstObservation = !initializedRef.current.has(el);
        const isPendingChunk = pendingChunkElementsRef.current.has(el);

        if (isFirstObservation) {
          initializedRef.current.add(el);
          pendingChunkElementsRef.current.delete(el);

          if (entry.isIntersecting) {
            if (isPendingChunk) {
              // Newly appended pagination chunk card entering immediately in view -> animate upward
              enteringFromBelow.push({ el, top: rect.top, left: rect.left, needsPaintFrame: true });
            } else {
              // Initial mount / filter change / restored scroll card in view -> immediate visible
              applyRevealState(el, 'visible', 0, true);
            }
          } else {
            const state: ScrollCardRevealState =
              rect.bottom <= rootTop + 1 ? 'hidden-above' : 'hidden-below';
            applyRevealState(el, state, 0, true);
          }
          continue;
        }

        const current = el.dataset.reveal as ScrollCardRevealState | undefined;

        if (entry.isIntersecting) {
          pendingChunkElementsRef.current.delete(el);
          if (current === 'hidden-above') {
            enteringFromAbove.push({ el, top: rect.top, left: rect.left });
          } else if (current === 'hidden-below') {
            enteringFromBelow.push({
              el,
              top: rect.top,
              left: rect.left,
              needsPaintFrame: isPendingChunk,
            });
          } else if (current !== 'visible') {
            applyRevealState(el, 'visible', 0, true);
          }
          // Already `visible` -> do nothing (prevents jitter / unnecessary replay)
        } else if (entry.intersectionRatio === 0) {
          if (rect.top >= rootBottom - 1) {
            // Card completely exited below the viewport (user scrolled UP)
            if (current !== 'hidden-below') {
              exitingBelow.push({ el, top: rect.top, left: rect.left });
            }
          } else if (rect.bottom <= rootTop + 1) {
            // Card completely exited above the viewport (user scrolled DOWN)
            if (current !== 'hidden-above') {
              exitingAbove.push(el);
            }
          } else if (rect.bottom > rootTop && rect.top < rootBottom) {
            // Defensive safety: never leave an overlapping element hidden
            applyRevealState(el, 'visible', 0, false);
          }
        }
      }

      // 1. Scrolling down / new pagination chunk: left-to-right staggered upward pop-in
      if (enteringFromBelow.length > 0) {
        const needsPaintMap = new Map(
          enteringFromBelow.map((item) => [item.el, item.needsPaintFrame]),
        );
        for (const row of groupElementsByVisualRow(enteringFromBelow)) {
          row.forEach((item, colIdx) => {
            const needsPaint = needsPaintMap.get(item.el) ?? false;
            if (needsPaint || item.el.dataset.reveal !== 'hidden-below') {
              applyRevealState(item.el, 'hidden-below', 0, true);
              scheduleRaf(() => {
                if (!item.el.isConnected || !elementsRef.current.has(item.el)) {
                  return;
                }
                applyRevealState(item.el, 'visible', colIdx * DOWN_STAGGER_STEP_MS, false);
              });
            } else {
              applyRevealState(item.el, 'visible', colIdx * DOWN_STAGGER_STEP_MS, false);
            }
          });
        }
      }

      // 2. Scrolling up (re-entering from top): reversed left-to-right (right -> left) downward glide
      if (enteringFromAbove.length > 0) {
        for (const row of groupElementsByVisualRow(enteringFromAbove)) {
          const lastCol = row.length - 1;
          row.forEach((item, colIdx) => {
            applyRevealState(item.el, 'visible', (lastCol - colIdx) * UP_STAGGER_STEP_MS, false);
          });
        }
      }

      // 3. Scrolling up (exiting at bottom): reversed left-to-right (right -> left) downward exit
      if (exitingBelow.length > 0) {
        for (const row of groupElementsByVisualRow(exitingBelow)) {
          const lastCol = row.length - 1;
          row.forEach((item, colIdx) => {
            applyRevealState(
              item.el,
              'hidden-below',
              (lastCol - colIdx) * UP_STAGGER_STEP_MS,
              false,
            );
          });
        }
      }

      // 4. Scrolling down (exiting past top): park silently above viewport for future scroll-up
      for (const el of exitingAbove) {
        applyRevealState(el, 'hidden-above', 0, true);
      }
    };

    const observer = new IntersectionObserver(handleEntries, {
      root: null,
      rootMargin: '0px',
      threshold: 0,
    });
    observerRef.current = observer;

    for (const el of elements) {
      observedRef.current.add(el);
      observer.observe(el);
    }

    // Mark observer primed after the current frame so subsequent mounts (Load more chunks)
    // animate smoothly without misclassifying filter-change mounts as pagination chunks.
    scheduleRaf(() => {
      isPrimedRef.current = true;
      revealAnyHiddenInViewport();
    });

    // Passive rAF-throttled + trailing idle safety check during scroll/resize: inspects mounted
    // elements directly so zero cards inside the viewport can ever remain stuck invisible.
    let scrollSweepScheduled = false;
    let idleTimerId: number | null = null;
    const handleViewportCheck = () => {
      if (!scrollSweepScheduled) {
        scrollSweepScheduled = true;
        scheduleRaf(() => {
          scrollSweepScheduled = false;
          revealAnyHiddenInViewport();
        });
      }
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
      }
      idleTimerId = window.setTimeout(() => {
        idleTimerId = null;
        revealAnyHiddenInViewport();
      }, 150);
    };

    window.addEventListener('scroll', handleViewportCheck, { passive: true });
    window.addEventListener('resize', handleViewportCheck, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleViewportCheck);
      window.removeEventListener('resize', handleViewportCheck);
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
      }
      cancelPendingRafs();
      observer.disconnect();
      observerRef.current = null;
      isPrimedRef.current = false;
    };
  }, [
    scopeKey,
    enabled,
    ready,
    applyRevealState,
    cancelPendingRafs,
    scheduleRaf,
    revealAnyHiddenInViewport,
  ]);

  const registerCard = useCallback(
    (element: HTMLElement | null) => {
      if (!element) {
        return;
      }

      elementsRef.current.add(element);

      if (
        !enabled ||
        !ready ||
        typeof window === 'undefined' ||
        typeof IntersectionObserver === 'undefined' ||
        prefersReducedMotion()
      ) {
        applyRevealState(element, 'visible', 0, true);
        return () => {
          elementsRef.current.delete(element);
        };
      }

      const observer = observerRef.current;
      if (observer && activeScopeRef.current === scopeKey) {
        if (!observedRef.current.has(element)) {
          observedRef.current.add(element);
          if (isPrimedRef.current) {
            // Newly appended pagination chunk card in the SAME active scope
            pendingChunkElementsRef.current.add(element);
            applyRevealState(element, 'hidden-below', 0, true);
            scheduleChunkSafetySweep();
          }
          observer.observe(element);
        }
      } else {
        // Mounting during a scope/filter transition before useEffect resets -> never stay hidden
        applyRevealState(element, 'visible', 0, true);
      }

      return () => {
        elementsRef.current.delete(element);
        observedRef.current.delete(element);
        initializedRef.current.delete(element);
        pendingChunkElementsRef.current.delete(element);
        observerRef.current?.unobserve(element);
        // Reset DOM reveal state cleanly so React 19 StrictMode unmount+remount never leaves
        // any newly appended chunk card stuck at opacity 0 or skipped by `observedRef`.
        applyRevealState(element, 'visible', 0, true);
      };
    },
    [scopeKey, enabled, ready, applyRevealState, scheduleChunkSafetySweep],
  );

  return { registerCard };
}
