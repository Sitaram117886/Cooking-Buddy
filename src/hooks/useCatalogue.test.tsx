import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalogueService from '@/services/catalogue';
import { CatalogueLoadError, resetCatalogueLoaderCache } from '@/services/catalogue';
import type { CatalogueDiscoveryBundle } from '@/types/catalogue';
import { useCatalogue } from './useCatalogue';

const MOCK_BUNDLE = {
  manifest: {
    schemaVersion: '1.0.0',
    catalogueVersion: '1.1.0',
    catalogueContentSha256: 'abc',
    counts: {
      sourceTotal: 1,
      approvedPoolTotal: 1,
      selectedCatalogueTotal: 1,
      chunkCount: 1,
      chunkSize: 250,
    },
    guardrails: {
      dietaryFilteringEnabled: false,
      canGuaranteeAllergySafety: false,
      assumesStaplesAvailable: false,
      supportsPublicRatings: false,
      includesNutritionSection: false,
      includesEquipmentFields: false,
    },
    searchIndex: { path: 'search-index.json', sha256: 's', byteSize: 100, recipeCount: 0 },
    matchingIndex: {
      path: 'matching-index.json',
      sha256: 'm',
      byteSize: 100,
      recipeCount: 0,
      ingredientRowCount: 0,
    },
    chunks: [],
    referenceData: {
      ingredientDictionary: { path: 'ingredients/dictionary.json', sha256: '1', byteSize: 10 },
      ingredientNormalization: {
        path: 'ingredients/normalization_mappings.json',
        sha256: '2',
        byteSize: 10,
      },
      ingredientSubstitutions: {
        path: 'ingredients/substitutions.json',
        sha256: '3',
        byteSize: 10,
      },
      allergens: { path: 'allergens/allergens.json', sha256: '4', byteSize: 10 },
      ingredientAllergenMappings: {
        path: 'allergens/ingredient_allergen_mappings.json',
        sha256: '5',
        byteSize: 10,
      },
      cuisines: { path: 'metadata/cuisines.json', sha256: '6', byteSize: 10 },
      courses: { path: 'metadata/courses.json', sha256: '7', byteSize: 10 },
      dietProvenance: { path: 'metadata/diet_provenance.json', sha256: '8', byteSize: 10 },
    },
  },
  searchIndex: { schemaVersion: '1.0.0', catalogueVersion: '1.1.0', recipeCount: 0, recipes: [] },
  dictionary: {
    schemaVersion: '1.0.0',
    assumesStaplesAvailable: false,
    categories: [],
    ingredients: [],
  },
  normalization: {
    schemaVersion: '1.0.0',
    aliasToIngredient: [],
    ambiguousOrCompoundTerms: [],
  },
  cuisines: { schemaVersion: '1.0.0', topLevelGroups: [], rawCuisineMappings: [] },
  courses: { schemaVersion: '1.0.0', courses: [] },
  allergens: { schemaVersion: '1.0.0', safetyDisclaimer: '', allergens: [] },
} as unknown as CatalogueDiscoveryBundle;

function CatalogueHarness() {
  const state = useCatalogue();
  return (
    <div>
      <span data-testid="status">{state.status}</span>
      {state.error && <span data-testid="error">{state.error.message}</span>}
    </div>
  );
}

function dispatchPageShow(persisted: boolean): void {
  const event = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
}

describe('useCatalogue bfcache & abort recovery (AUD-02)', () => {
  beforeEach(() => {
    resetCatalogueLoaderCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetCatalogueLoaderCache();
  });

  it('retries cleanly on bfcache pageshow (persisted=true) after an aborted load and avoids reloads once ready', async () => {
    const loadSpy = vi
      .spyOn(catalogueService, 'loadDiscoveryBundle')
      .mockRejectedValueOnce(
        new CatalogueLoadError('ABORTED', 'manifest.json', 'Cancelled during navigation.'),
      )
      .mockResolvedValueOnce(MOCK_BUNDLE);

    render(<CatalogueHarness />);

    await waitFor(() => {
      expect(loadSpy).toHaveBeenCalledTimes(1);
    });
    // Flush the aborted promise rejection microtask
    await act(async () => {
      await Promise.resolve();
    });
    // Aborted load does not flash an error state
    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    expect(screen.queryByTestId('error')).not.toBeInTheDocument();

    // Non-bfcache pageshow (persisted=false) must NOT trigger a duplicate request
    act(() => {
      dispatchPageShow(false);
    });
    expect(loadSpy).toHaveBeenCalledTimes(1);

    // bfcache restore (persisted=true) triggers safe recovery load
    act(() => {
      dispatchPageShow(true);
    });

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('ready');
    });
    expect(loadSpy).toHaveBeenCalledTimes(2);

    // Further pageshow events once ready must NOT trigger unnecessary reloads
    act(() => {
      dispatchPageShow(true);
    });
    expect(loadSpy).toHaveBeenCalledTimes(2);
  });

  it('surfaces genuine NETWORK_ERROR failures normally', async () => {
    vi.spyOn(catalogueService, 'loadDiscoveryBundle').mockRejectedValueOnce(
      new CatalogueLoadError('NETWORK_ERROR', 'manifest.json', 'Unable to fetch catalogue.'),
    );

    render(<CatalogueHarness />);

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('error');
    });
    expect(screen.getByTestId('error')).toHaveTextContent('Unable to fetch catalogue.');
  });
});
