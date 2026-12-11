import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CatalogueLoadError,
  getCachedDiscoveryBundle,
  loadDiscoveryBundle,
  loadRecipeChunk,
  resetCatalogueLoaderCache,
  type FetchLike,
} from './catalogueLoader';

function makeMockFixtures() {
  const manifest = {
    schemaVersion: '1.0.0',
    catalogueVersion: '1.0.0',
    catalogueContentSha256: 'abc123',
    counts: {
      sourceTotal: 6871,
      approvedPoolTotal: 5705,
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
    searchIndex: {
      path: 'search-index.json',
      recipeCount: 1,
      sha256: 'idxsha',
      byteSize: 120,
    },
    chunks: [
      {
        chunkId: 'recipes-001',
        path: 'recipes/recipes-001.json',
        recipeCount: 1,
        firstRecipeId: 'cb-in-00001',
        lastRecipeId: 'cb-in-00001',
        sha256: 'ch1sha',
        byteSize: 500,
      },
    ],
    referenceData: {
      ingredientDictionary: { path: 'ingredients/dictionary.json', sha256: 's1', byteSize: 10 },
      ingredientNormalization: {
        path: 'ingredients/normalization_mappings.json',
        sha256: 's2',
        byteSize: 10,
      },
      ingredientSubstitutions: {
        path: 'ingredients/substitutions.json',
        sha256: 's3',
        byteSize: 10,
      },
      allergens: { path: 'allergens/allergens.json', sha256: 's4', byteSize: 10 },
      ingredientAllergenMappings: {
        path: 'allergens/ingredient_allergen_mappings.json',
        sha256: 's5',
        byteSize: 10,
      },
      cuisines: { path: 'metadata/cuisines.json', sha256: 's6', byteSize: 10 },
      courses: { path: 'metadata/courses.json', sha256: 's7', byteSize: 10 },
      dietProvenance: { path: 'metadata/diet_provenance.json', sha256: 's8', byteSize: 10 },
    },
  };

  const payloads: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifest,
    '/recipe-data/search-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 1,
      recipes: [
        {
          recipeId: 'cb-in-00001',
          chunkId: 'recipes-001',
          name: 'Masala Karela Recipe',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'Indian',
          courseDisplay: 'Side Dish',
          isDietLikeCourse: false,
          totalTimeMins: 45,
          difficulty: 'Medium',
          quickEasyBucket: '30_to_45',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-bitter-gourd'],
          verifiedAllergenIds: [],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
      ],
    },
    '/recipe-data/ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      assumesStaplesAvailable: false,
      ingredients: [
        {
          ingredientId: 'ing-bitter-gourd',
          canonicalName: 'Bitter Gourd',
          normalizedName: 'bitter gourd',
          categoryId: 'cat-vegetables',
          primaryLanguage: 'en',
          aliases: [{ alias: 'karela', normalized: 'karela', language: 'hi' }],
          distinctFrom: [],
        },
      ],
    },
    '/recipe-data/ingredients/normalization_mappings.json': {
      schemaVersion: '1.0.0',
      aliasToIngredient: [
        {
          normalizedAlias: 'karela',
          displayAlias: 'karela',
          ingredientId: 'ing-bitter-gourd',
          canonicalName: 'Bitter Gourd',
          language: 'hi',
          isCanonical: false,
        },
      ],
    },
    '/recipe-data/metadata/cuisines.json': {
      schemaVersion: '1.0.0',
      topLevelGroups: [
        {
          groupId: 'cuisine-group-indian',
          name: 'Indian',
          sourceRowCount: 1,
          approvedPoolRowCount: 1,
        },
      ],
      rawCuisineMappings: [
        {
          rawLabel: 'Indian',
          normalizedDisplay: 'Indian',
          topLevelGroup: 'Indian',
          reviewFlag: 'standard',
        },
      ],
    },
    '/recipe-data/metadata/courses.json': {
      schemaVersion: '1.0.0',
      courses: [
        { rawLabel: 'Side Dish', courseId: 'course-side-dish', isDietLikeSourceLabel: false },
      ],
    },
    '/recipe-data/allergens/allergens.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Cannot guarantee allergy safety.',
      allergens: [
        { allergenId: 'alg-dairy', displayName: 'Milk & Dairy', description: 'Dairy products.' },
      ],
    },
    '/recipe-data/recipes/recipes-001.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      chunkIndex: 1,
      chunkId: 'recipes-001',
      recipeCount: 1,
      firstRecipeId: 'cb-in-00001',
      lastRecipeId: 'cb-in-00001',
      recipes: [{ recipeId: 'cb-in-00001', name: 'Masala Karela Recipe' }],
    },
  };

  return payloads;
}

describe('catalogueLoader', () => {
  afterEach(() => {
    resetCatalogueLoaderCache();
  });

  it('loads, validates, caches, and deduplicates concurrent discovery bundle requests', async () => {
    const payloads = makeMockFixtures();
    const fetchSpy = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    const [a, b] = await Promise.all([
      loadDiscoveryBundle({ fetchFn: fetchSpy }),
      loadDiscoveryBundle({ fetchFn: fetchSpy }),
    ]);

    expect(a).toBe(b);
    expect(getCachedDiscoveryBundle()).toBe(a);
    // 1 manifest + 6 discovery resources fetched only once
    expect(fetchSpy).toHaveBeenCalledTimes(7);

    // Subsequent call uses in-memory cache with zero extra fetches
    const c = await loadDiscoveryBundle({ fetchFn: fetchSpy });
    expect(c).toBe(a);
    expect(fetchSpy).toHaveBeenCalledTimes(7);
  });

  it('evicts failed discovery loads from cache so retry succeeds cleanly', async () => {
    const payloads = makeMockFixtures();
    let shouldFail = true;
    const fetchSpy = vi.fn<FetchLike>(async (url) => {
      if (shouldFail) {
        throw new Error('Offline network error');
      }
      return {
        ok: true,
        status: 200,
        json: async () => payloads[url],
      };
    });

    await expect(loadDiscoveryBundle({ fetchFn: fetchSpy })).rejects.toThrow(CatalogueLoadError);
    expect(getCachedDiscoveryBundle()).toBeNull();

    shouldFail = false;
    const bundle = await loadDiscoveryBundle({ fetchFn: fetchSpy });
    expect(bundle.searchIndex.recipeCount).toBe(1);
    expect(getCachedDiscoveryBundle()).toBe(bundle);
  });

  it('rejects malformed JSON payloads with CatalogueLoadError INVALID_DATA', async () => {
    const fetchSpy = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ invalid: true }),
    }));

    await expect(loadDiscoveryBundle({ fetchFn: fetchSpy })).rejects.toMatchObject({
      name: 'CatalogueLoadError',
      code: 'INVALID_DATA',
    });
  });

  it('lazily loads and caches full recipe chunks and throws CHUNK_NOT_FOUND for unknown chunk IDs', async () => {
    const payloads = makeMockFixtures();
    const fetchSpy = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    const chunk1 = await loadRecipeChunk('recipes-001', { fetchFn: fetchSpy });
    const chunk2 = await loadRecipeChunk('recipes-001', { fetchFn: fetchSpy });
    expect(chunk1).toBe(chunk2);
    expect(chunk1.chunkId).toBe('recipes-001');
    expect(fetchSpy).toHaveBeenCalledTimes(8); // 7 discovery + 1 chunk

    await expect(loadRecipeChunk('recipes-999', { fetchFn: fetchSpy })).rejects.toMatchObject({
      code: 'CHUNK_NOT_FOUND',
    });
  });
});
