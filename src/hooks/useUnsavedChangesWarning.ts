import { useEffect } from 'react';
import { useBlocker } from 'react-router';

export interface UseUnsavedChangesWarningOptions {
  /** Whether the current view has unsaved user input that must not be silently discarded. */
  when: boolean;
}

export interface UnsavedChangesWarningState {
  isBlocked: boolean;
  proceed: () => void;
  reset: () => void;
}

/**
 * Protects unsaved user input across both:
 * 1. Browser refresh / tab close (`beforeunload`), and
 * 2. In-app React Router navigation (`useBlocker`).
 */
export function useUnsavedChangesWarning({
  when,
}: UseUnsavedChangesWarningOptions): UnsavedChangesWarningState {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  useEffect(() => {
    if (!when || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [when]);

  return {
    isBlocked: blocker.state === 'blocked',
    proceed: () => {
      if (blocker.state === 'blocked') {
        blocker.proceed();
      }
    },
    reset: () => {
      if (blocker.state === 'blocked') {
        blocker.reset();
      }
    },
  };
}
