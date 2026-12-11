import { useCallback, useEffect, useState } from 'react';
import {
  getCachedDiscoveryBundle,
  loadDiscoveryBundle,
  type CatalogueLoaderOptions,
} from '@/services/catalogue';
import { createDiscoverySearchEngine, type DiscoverySearchEngine } from '@/services/search';
import type { CatalogueDiscoveryBundle } from '@/types/catalogue';

let cachedEngineBundle: CatalogueDiscoveryBundle | null = null;
let cachedEngine: DiscoverySearchEngine | null = null;

function getOrCreateEngine(bundle: CatalogueDiscoveryBundle): DiscoverySearchEngine {
  if (cachedEngine && cachedEngineBundle === bundle) {
    return cachedEngine;
  }
  cachedEngineBundle = bundle;
  cachedEngine = createDiscoverySearchEngine(bundle);
  return cachedEngine;
}

export interface UseCatalogueState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly bundle: CatalogueDiscoveryBundle | null;
  readonly engine: DiscoverySearchEngine | null;
  readonly error: Error | null;
  readonly retry: () => void;
}

/**
 * Loads the Stage 4 discovery bundle once per session and memoizes the
 * deterministic search engine in memory.
 */
export function useCatalogue(options?: CatalogueLoaderOptions): UseCatalogueState {
  const initialBundle = getCachedDiscoveryBundle();
  const [bundle, setBundle] = useState<CatalogueDiscoveryBundle | null>(initialBundle);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (bundle) {
      return;
    }

    let active = true;
    void loadDiscoveryBundle(options)
      .then((loaded) => {
        if (!active) return;
        setBundle(loaded);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err : new Error('Failed to load recipe catalogue.'));
      });

    return () => {
      active = false;
    };
  }, [bundle, attempt, options]);

  const retry = useCallback(() => {
    setError(null);
    setBundle(null);
    setAttempt((n) => n + 1);
  }, []);

  if (bundle) {
    return {
      status: 'ready',
      bundle,
      engine: getOrCreateEngine(bundle),
      error: null,
      retry,
    };
  }

  if (error) {
    return {
      status: 'error',
      bundle: null,
      engine: null,
      error,
      retry,
    };
  }

  return {
    status: 'loading',
    bundle: null,
    engine: null,
    error: null,
    retry,
  };
}
