import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

export const MOBILE_VIEWPORT_MEDIA_QUERY = '(max-width: 639px)';

export interface VisualViewportState {
  readonly height: number;
  readonly width: number;
  readonly offsetTop: number;
  readonly keyboardInset: number;
  readonly isKeyboardOpen: boolean;
  readonly hasVisualViewport: boolean;
}

const KEYBOARD_OPEN_THRESHOLD_PX = 100;

function readViewportMetrics(baselineHeight: number): VisualViewportState {
  if (typeof window === 'undefined') {
    return {
      height: 0,
      width: 0,
      offsetTop: 0,
      keyboardInset: 0,
      isKeyboardOpen: false,
      hasVisualViewport: false,
    };
  }

  const vv = window.visualViewport;
  if (vv) {
    const visibleHeight = Math.round(vv.height);
    const offsetTop = Math.round(vv.offsetTop);
    const width = Math.round(vv.width);
    const referenceHeight = Math.max(window.innerHeight, baselineHeight);
    const keyboardInset = Math.max(0, Math.round(referenceHeight - (vv.height + vv.offsetTop)));
    return {
      height: visibleHeight,
      width,
      offsetTop,
      keyboardInset,
      isKeyboardOpen: keyboardInset >= KEYBOARD_OPEN_THRESHOLD_PX,
      hasVisualViewport: true,
    };
  }

  const fallbackHeight = Math.round(window.innerHeight);
  const referenceHeight = Math.max(fallbackHeight, baselineHeight);
  const keyboardInset = Math.max(0, Math.round(referenceHeight - fallbackHeight));
  return {
    height: fallbackHeight,
    width: Math.round(window.innerWidth),
    offsetTop: 0,
    keyboardInset,
    isKeyboardOpen: keyboardInset >= KEYBOARD_OPEN_THRESHOLD_PX,
    hasVisualViewport: false,
  };
}

/**
 * Mobile-only (<640px) Visual Viewport tracker.
 *
 * - Returns `null` and attaches zero listeners on tablet/desktop (>=640px) or when disabled.
 * - Uses `window.visualViewport` (`height`, `offsetTop`, `resize`, `scroll`) where available
 *   without assuming a fixed keyboard height.
 * - Falls back gracefully to `window.innerHeight` when `window.visualViewport` is unavailable.
 */
export function useVisualViewport(enabled: boolean): VisualViewportState | null {
  const isMobile = useMediaQuery(MOBILE_VIEWPORT_MEDIA_QUERY, false);
  const active = isMobile && enabled;

  const baselineHeightRef = useRef<number>(typeof window !== 'undefined' ? window.innerHeight : 0);
  const lastWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 0);

  const [state, setState] = useState<VisualViewportState | null>(() =>
    active ? readViewportMetrics(typeof window !== 'undefined' ? window.innerHeight : 0) : null,
  );

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      return;
    }

    let rafId: number | null = null;
    let isScheduled = false;

    const update = () => {
      isScheduled = false;
      rafId = null;
      const currentWidth = Math.round(window.visualViewport?.width ?? window.innerWidth);
      const currentHeight = Math.round(window.visualViewport?.height ?? window.innerHeight);

      // Reset baseline on orientation change / significant width change
      if (Math.abs(currentWidth - lastWidthRef.current) > 60) {
        lastWidthRef.current = currentWidth;
        baselineHeightRef.current = Math.max(window.innerHeight, currentHeight);
      } else if (currentHeight > baselineHeightRef.current) {
        baselineHeightRef.current = Math.max(window.innerHeight, currentHeight);
      }

      const next = readViewportMetrics(baselineHeightRef.current);
      setState((prev) => {
        if (
          prev &&
          prev.height === next.height &&
          prev.width === next.width &&
          prev.offsetTop === next.offsetTop &&
          prev.keyboardInset === next.keyboardInset &&
          prev.isKeyboardOpen === next.isKeyboardOpen &&
          prev.hasVisualViewport === next.hasVisualViewport
        ) {
          return prev;
        }
        return next;
      });
    };

    const scheduleUpdate = () => {
      if (isScheduled) return;
      isScheduled = true;
      const id = window.requestAnimationFrame(update);
      if (isScheduled) {
        rafId = id;
      }
    };

    // Sync immediately on activation via rAF so initial dimensions reflect live state
    scheduleUpdate();

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleUpdate);
    vv?.addEventListener('scroll', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      vv?.removeEventListener('resize', scheduleUpdate);
      vv?.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [active]);

  return active ? state : null;
}
