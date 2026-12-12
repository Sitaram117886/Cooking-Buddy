import { useEffect, useRef, useState } from 'react';

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
  removeEventListener?(type: 'release', listener: () => void): void;
}

export interface ScreenWakeLockApiLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

function getDefaultWakeLockApi(): ScreenWakeLockApiLike | null {
  if (
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    navigator.wakeLock &&
    typeof (navigator.wakeLock as unknown as ScreenWakeLockApiLike).request === 'function'
  ) {
    return navigator.wakeLock as unknown as ScreenWakeLockApiLike;
  }
  return null;
}

export interface UseScreenWakeLockResult {
  readonly isSupported: boolean;
  readonly isActive: boolean;
}

/**
 * Blueprint §8.3 / §15.5 Screen Wake Lock controller:
 * Keeps screen awake while a cooking session is actively owned, re-acquires on visibility
 * return, releases cleanly on pause/exit/unmount, and degrades silently when unsupported.
 */
export function useScreenWakeLock(
  enabled: boolean,
  apiOverride?: ScreenWakeLockApiLike | null,
): UseScreenWakeLockResult {
  const api = apiOverride !== undefined ? apiOverride : getDefaultWakeLockApi();
  const isSupported = api !== null;
  const [acquired, setAcquired] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    if (!api || !enabled) {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current) {
        void current.release().catch(() => {});
      }
      return;
    }

    let cancelled = false;

    const releaseCurrent = () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current) {
        void current.release().catch(() => {});
      }
    };

    const acquire = async () => {
      if (cancelled || sentinelRef.current) {
        return;
      }
      try {
        const sentinel = await api.request('screen');
        if (cancelled) {
          void sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setAcquired(true);
        const onRelease = () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
          }
          if (!cancelled) {
            setAcquired(false);
          }
        };
        sentinel.addEventListener?.('release', onRelease);
      } catch {
        // Silent graceful fallback on power-saving or permission rejection.
        if (!cancelled) {
          setAcquired(false);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    void acquire();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      releaseCurrent();
      setAcquired(false);
    };
  }, [api, enabled]);

  return { isSupported, isActive: Boolean(api && enabled && acquired) };
}
