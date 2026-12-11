import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let openOverlayCount = 0;
let previousBodyOverflow = '';
const activeOverlayStack: symbol[] = [];

function isTopmostOverlay(token: symbol): boolean {
  return activeOverlayStack[activeOverlayStack.length - 1] === token;
}

function lockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  if (openOverlayCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  openOverlayCount += 1;
}

function unlockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  openOverlayCount = Math.max(0, openOverlayCount - 1);
  if (openOverlayCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
  }
}

export interface UseOverlayBehaviorOptions {
  isOpen: boolean;
  onClose: () => void;
  containerRef: RefObject<HTMLElement | null>;
  closeOnEscape?: boolean;
}

/**
 * Shared accessible modal/panel/sheet behavior:
 * - Locks body scroll safely (supports nested overlays)
 * - Moves focus into the overlay on open and restores prior focus on close
 * - Traps Tab / Shift+Tab focus within the overlay
 * - Closes on Escape when enabled
 */
export function useOverlayBehavior({
  isOpen,
  onClose,
  containerRef,
  closeOnEscape = true,
}: UseOverlayBehaviorOptions): void {
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeOnEscapeRef.current = closeOnEscape;
  }, [closeOnEscape]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      return;
    }

    const overlayToken = Symbol('overlay');
    activeOverlayStack.push(overlayToken);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    lockBodyScroll();

    const container = containerRef.current;
    if (container) {
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      const first = focusables[0];
      if (first) {
        first.focus();
      } else {
        container.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopmostOverlay(overlayToken)) {
        return;
      }

      if (event.key === 'Escape') {
        if (event.defaultPrevented || !closeOnEscapeRef.current) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !containerRef.current) {
        return;
      }

      const focusables = Array.from(
        containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );

      if (focusables.length === 0) {
        event.preventDefault();
        containerRef.current.focus();
        return;
      }

      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !containerRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !containerRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const stackIndex = activeOverlayStack.lastIndexOf(overlayToken);
      if (stackIndex !== -1) {
        activeOverlayStack.splice(stackIndex, 1);
      }
      unlockBodyScroll();
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, containerRef]);
}
