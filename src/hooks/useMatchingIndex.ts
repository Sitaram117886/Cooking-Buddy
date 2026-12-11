import { useCallback, useEffect, useState } from 'react';
import {
  getCachedMatchingBundle,
  loadMatchingBundle,
  type CatalogueLoaderOptions,
} from '@/services/catalogue';
import type { CatalogueMatchingBundle } from '@/types/catalogue';

export interface UseMatchingIndexState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly matchingBundle: CatalogueMatchingBundle | null;
  readonly error: Error | null;
  readonly retry: () => void;
}

/**
 * Lazily loads and caches `matching-index.json` + `substitutions.json` (S5-D1).
 * Invoked only by What Can I Cook? so Explore and Search never pay its payload cost.
 */
export function useMatchingIndex(options?: CatalogueLoaderOptions): UseMatchingIndexState {
  const initialBundle = getCachedMatchingBundle();
  const [matchingBundle, setMatchingBundle] = useState<CatalogueMatchingBundle | null>(
    initialBundle,
  );
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (matchingBundle) {
      return;
    }

    let active = true;
    void loadMatchingBundle(options)
      .then((loaded) => {
        if (!active) return;
        setMatchingBundle(loaded);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err
            : new Error('Failed to load ingredient matching data. Please try again.'),
        );
      });

    return () => {
      active = false;
    };
  }, [matchingBundle, attempt, options]);

  const retry = useCallback(() => {
    setError(null);
    setMatchingBundle(null);
    setAttempt((n) => n + 1);
  }, []);

  if (matchingBundle) {
    return {
      status: 'ready',
      matchingBundle,
      error: null,
      retry,
    };
  }

  if (error) {
    return {
      status: 'error',
      matchingBundle: null,
      error,
      retry,
    };
  }

  return {
    status: 'loading',
    matchingBundle: null,
    error: null,
    retry,
  };
}
