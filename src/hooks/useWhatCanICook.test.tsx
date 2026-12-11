import { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import allergensData from '../../recipe-data/allergens/allergens.json';
import dictionaryData from '../../recipe-data/ingredients/dictionary.json';
import normalizationData from '../../recipe-data/ingredients/normalization_mappings.json';
import substitutionsData from '../../recipe-data/ingredients/substitutions.json';
import manifestData from '../../recipe-data/manifest.json';
import matchingIndexData from '../../recipe-data/matching-index.json';
import coursesData from '../../recipe-data/metadata/courses.json';
import cuisinesData from '../../recipe-data/metadata/cuisines.json';
import searchIndexData from '../../recipe-data/search-index.json';
import type {
  CatalogueDiscoveryBundle,
  CatalogueMatchingBundle,
  MatchingRecipeIngredientRow,
} from '@/types/catalogue';
import { resetWhatCanICookSessionState, useWhatCanICook } from './useWhatCanICook';

const discoveryBundle: CatalogueDiscoveryBundle = {
  manifest: manifestData as unknown as CatalogueDiscoveryBundle['manifest'],
  searchIndex: searchIndexData as unknown as CatalogueDiscoveryBundle['searchIndex'],
  dictionary: dictionaryData as unknown as CatalogueDiscoveryBundle['dictionary'],
  normalization: normalizationData as unknown as CatalogueDiscoveryBundle['normalization'],
  cuisines: cuisinesData as unknown as CatalogueDiscoveryBundle['cuisines'],
  courses: coursesData as unknown as CatalogueDiscoveryBundle['courses'],
  allergens: allergensData as unknown as CatalogueDiscoveryBundle['allergens'],
};

const rawMatching = matchingIndexData as unknown as {
  schemaVersion: string;
  catalogueVersion: string;
  recipeCount: number;
  ingredientRowCount: number;
  recipes: Array<{
    recipeId: string;
    ingredients: Array<
      [
        string,
        'essential' | 'optional',
        number | null,
        number | null,
        string | null,
        string | null,
        MatchingRecipeIngredientRow['quantityType'],
      ]
    >;
  }>;
};

const matchingBundle: CatalogueMatchingBundle = {
  matchingIndex: {
    schemaVersion: rawMatching.schemaVersion,
    catalogueVersion: rawMatching.catalogueVersion,
    recipeCount: rawMatching.recipeCount,
    ingredientRowCount: rawMatching.ingredientRowCount,
    recipes: rawMatching.recipes.map((r) => ({
      recipeId: r.recipeId,
      ingredients: r.ingredients.map(
        ([ingredientId, role, quantity, quantityMax, unit, unitNormalized, quantityType]) => ({
          ingredientId,
          role,
          quantity,
          quantityMax,
          unit,
          unitNormalized,
          quantityType,
        }),
      ),
    })),
  },
  substitutions: substitutionsData as unknown as CatalogueMatchingBundle['substitutions'],
};

function StrictWrapper({ children }: { children: ReactNode }) {
  return <StrictMode>{children}</StrictMode>;
}

describe('useWhatCanICook (AUD-01 purity/return values & AUD-07 in-session persistence)', () => {
  afterEach(() => {
    resetWhatCanICookSessionState();
  });

  it('returns accurate synchronous booleans for addCanonical and addManual under React StrictMode and sets pure duplicate feedback (AUD-01)', () => {
    const { result } = renderHook(
      () =>
        useWhatCanICook({
          discoveryBundle,
          matchingBundle,
          dislikedIngredients: [],
        }),
      { wrapper: StrictWrapper },
    );

    let addedFirst = false;
    act(() => {
      addedFirst = result.current.addCanonical('ing-potato', 'Aloo');
    });
    expect(addedFirst).toBe(true);
    expect(result.current.selectedIngredients).toHaveLength(1);
    expect(result.current.feedback?.kind).toBe('added_alias');

    // Duplicate canonical addition returns false synchronously and sets duplicate feedback
    let addedDup = true;
    act(() => {
      addedDup = result.current.addCanonical('ing-potato', 'Potato');
    });
    expect(addedDup).toBe(false);
    expect(result.current.selectedIngredients).toHaveLength(1);
    expect(result.current.feedback?.kind).toBe('duplicate');

    // Manual addition returns true first time, false on case-insensitive duplicate
    let addedManual = false;
    act(() => {
      addedManual = result.current.addManual('Dragon Fruit');
    });
    expect(addedManual).toBe(true);
    expect(result.current.selectedIngredients).toHaveLength(2);

    let addedManualDup = true;
    act(() => {
      addedManualDup = result.current.addManual('  dragon fruit  ');
    });
    expect(addedManualDup).toBe(false);
    expect(result.current.selectedIngredients).toHaveLength(2);
    expect(result.current.feedback?.kind).toBe('duplicate');
  });

  it('preserves selected ingredients, quantities, units, and mode across unmount/remount and resets cleanly for fresh sessions (AUD-07)', () => {
    const first = renderHook(() =>
      useWhatCanICook({
        discoveryBundle,
        matchingBundle,
        dislikedIngredients: [],
      }),
    );

    act(() => {
      first.result.current.setMode('detailed');
      first.result.current.addCanonical('ing-mango');
      first.result.current.updateQuantityInput('ing-mango', '720');
      first.result.current.updateUnit('ing-mango', 'ml');
    });

    first.unmount();

    // Remounting within the same SPA session (e.g. browser Back) restores state
    const second = renderHook(() =>
      useWhatCanICook({
        discoveryBundle,
        matchingBundle,
        dislikedIngredients: [],
      }),
    );
    expect(second.result.current.mode).toBe('detailed');
    expect(second.result.current.selectedIngredients).toHaveLength(1);
    expect(second.result.current.selectedIngredients[0]?.quantityInput).toBe('720');
    expect(second.result.current.selectedIngredients[0]?.quantity).toBe(720);
    expect(second.result.current.selectedIngredients[0]?.unit).toBe('ml');
    second.unmount();

    // Fresh app session starts in Quick Mode with empty selection
    resetWhatCanICookSessionState();
    const fresh = renderHook(() =>
      useWhatCanICook({
        discoveryBundle,
        matchingBundle,
        dislikedIngredients: [],
      }),
    );
    expect(fresh.result.current.mode).toBe('quick');
    expect(fresh.result.current.selectedIngredients).toEqual([]);
  });
});
