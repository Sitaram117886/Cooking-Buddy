import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CatalogueLoadError,
  getCachedAllergenMappings,
  getCachedDiscoveryBundle,
  getCachedMatchingBundle,
  getCachedSubstitutions,
  loadAllergenMappings,
  loadDiscoveryBundle,
  loadMatchingBundle,
  loadRecipeById,
  loadRecipeChunk,
  loadSubstitutions,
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
    matchingIndex: {
      path: 'matching-index.json',
      recipeCount: 1,
      ingredientRowCount: 3,
      sha256: 'matchsha',
      byteSize: 220,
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
    '/recipe-data/matching-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 1,
      ingredientRowCount: 3,
      tupleFields: [
        'ingredientId',
        'role',
        'quantity',
        'quantityMax',
        'unit',
        'unitNormalized',
        'quantityType',
      ],
      recipes: [
        {
          recipeId: 'cb-in-00001',
          ingredients: [
            ['ing-bitter-gourd', 'essential', 6, null, null, null, 'exact'],
            ['ing-bitter-gourd', 'essential', 1, 2, 'cups', 'cup', 'range'],
            ['ing-bitter-gourd', 'optional', null, null, null, null, 'unspecified'],
          ],
        },
      ],
    },
    '/recipe-data/ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      assumesStaplesAvailable: false,
      categories: [
        { categoryId: 'cat-vegetables', displayName: 'Vegetables', description: 'Fresh produce.' },
      ],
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
      ambiguousOrCompoundTerms: [
        {
          term: 'lal mirch',
          normalizedTerm: 'lal mirch',
          reason: 'Ambiguous between fresh, dry, and powder.',
          candidateIngredientIds: [
            'ing-red-chilli-fresh',
            'ing-red-chilli-dry',
            'ing-red-chilli-powder',
          ],
          handlingPolicy: 'require_context_or_manual_review',
        },
      ],
    },
    '/recipe-data/ingredients/substitutions.json': {
      schemaVersion: '1.0.0',
      policy: 'Only explicitly approved recipe-specific substitutions count.',
      approvedSubstitutions: [],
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
    '/recipe-data/allergens/ingredient_allergen_mappings.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Cannot guarantee allergy safety.',
      runtimeInterpretationRules: {
        verified: 'Confirmed listed allergen source.',
        needs_review: 'Verify product label.',
      },
      unresolvedAllergenPolicyNotes: [],
      mappings: [
        {
          ingredientId: 'ing-bitter-gourd',
          allergenId: 'alg-dairy',
          verificationStatus: 'needs_review',
          basis: 'test',
          evidenceNote: 'Fixture note.',
        },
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
      recipes: [
        {
          recipeId: 'cb-in-00001',
          catalogueVersion: '1.0.0',
          source: {
            Srno: '1',
            RecipeName: 'Masala Karela Recipe',
            TranslatedRecipeName: 'Masala Karela Recipe',
            Ingredients: '6 Karela',
            TranslatedIngredients: '6 Karela',
            PrepTimeInMins: '15',
            CookTimeInMins: '30',
            TotalTimeInMins: '45',
            Servings: '6',
            Cuisine: 'Indian',
            Course: 'Side Dish',
            Diet: 'Diabetic Friendly',
            Instructions: 'Cook karela.',
            TranslatedInstructions: 'Cook karela.',
            URL: 'https://example.com/karela',
          },
          name: 'Masala Karela Recipe',
          description: null,
          prepTimeMins: 15,
          cookTimeMins: 30,
          totalTimeMins: 45,
          servings: 6,
          difficulty: 'Medium',
          quickEasyBucket: '30_to_45',
          image: {
            type: 'placeholder',
            sourceImageAvailable: false,
            placeholderKey: 'placeholder-indian',
          },
          cuisine: {
            rawLabel: 'Indian',
            displayLabel: 'Indian',
            topLevelGroup: 'Indian',
            reviewFlag: 'standard',
          },
          course: {
            rawLabel: 'Side Dish',
            displayLabel: 'Side Dish',
            isDietLikeSourceLabel: false,
          },
          dietProvenance: {
            rawLabel: 'Diabetic Friendly',
            dietaryFilteringEnabled: false,
            isVerifiedClaim: false,
          },
          ingredients: [
            {
              position: 1,
              ingredientId: 'ing-bitter-gourd',
              categoryId: 'cat-vegetables',
              resolutionStatus: 'mapped',
              originalText: '6 Karela (Bitter Gourd)',
              displayName: 'Bitter Gourd',
              normalizedName: 'bitter gourd',
              quantity: 6,
              quantityMax: null,
              unit: null,
              unitNormalized: null,
              quantityType: 'exact',
              prepNote: null,
              role: 'essential',
            },
          ],
          allergenInfo: {
            verifiedAllergenIds: [],
            needsReviewAllergenIds: [],
            hasUnresolvedOrAmbiguousIngredients: false,
            canGuaranteeAllergySafety: false,
          },
          stepSplitBasis: 'single_unsplit_block',
          steps: [
            {
              stepId: 'step-1',
              order: 1,
              text: 'Cook karela.',
              durationSeconds: null,
              durationSource: 'unspecified',
            },
          ],
          tasks: [
            {
              taskId: 'task-1',
              stepId: 'step-1',
              order: 1,
              dependsOn: [],
              durationSeconds: null,
              durationSource: 'unspecified',
            },
          ],
          sourceTraceability: {
            sourceSrno: 1,
            sourceUrl: 'https://example.com/karela',
            sourceOrigin: 'english_original',
            qualificationStatus: 'Approved',
            auditFlags: [],
            duplicateCanonicalForSrnos: [],
          },
        },
      ],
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

  it('classifies pagehide fetch and response.json() aborts as ABORTED without hiding NETWORK_ERROR or malformed JSON INVALID_DATA (AUD-02)', async () => {
    const payloads = makeMockFixtures();
    const originalFetch = globalThis.fetch;

    try {
      // 1. pagehide aborts an in-flight fetch() cleanly -> ABORTED + cache eviction
      const fetchAbortSpy = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          const sig = init?.signal;
          expect(sig).toBeDefined();
          const onAbort = () => {
            const err = new Error('The operation was aborted.');
            err.name = 'AbortError';
            reject(err);
          };
          if (sig?.aborted) {
            onAbort();
          } else {
            sig?.addEventListener('abort', onAbort, { once: true });
          }
        });
      });
      globalThis.fetch = fetchAbortSpy as unknown as typeof fetch;

      const pendingFetch = loadDiscoveryBundle();
      window.dispatchEvent(new Event('pagehide'));
      await expect(pendingFetch).rejects.toMatchObject({
        name: 'CatalogueLoadError',
        code: 'ABORTED',
      });
      expect(getCachedDiscoveryBundle()).toBeNull();

      // 1b. A new fetch started while the page is already in pagehide aborts immediately
      // without issuing a network request, and clears cleanly on pageshow (bfcache restore).
      const postHideCallsBefore = fetchAbortSpy.mock.calls.length;
      await expect(loadDiscoveryBundle()).rejects.toMatchObject({
        name: 'CatalogueLoadError',
        code: 'ABORTED',
      });
      expect(fetchAbortSpy.mock.calls.length).toBe(postHideCallsBefore);
      window.dispatchEvent(new Event('pageshow'));

      // 2. pagehide aborts DURING response.json() body parsing -> ABORTED (NOT INVALID_DATA)
      const bodyAbortSpy = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        const sig = init?.signal;
        return {
          ok: true,
          status: 200,
          json: () =>
            new Promise<unknown>((_resolve, reject) => {
              const onAbort = () => {
                const err = new Error('Body stream aborted.');
                err.name = 'AbortError';
                reject(err);
              };
              if (sig?.aborted) {
                onAbort();
              } else {
                sig?.addEventListener('abort', onAbort, { once: true });
              }
            }),
        } as unknown as Response;
      });
      globalThis.fetch = bodyAbortSpy as unknown as typeof fetch;

      const pendingBody = loadDiscoveryBundle();
      await Promise.resolve();
      window.dispatchEvent(new Event('pagehide'));
      await expect(pendingBody).rejects.toMatchObject({
        name: 'CatalogueLoadError',
        code: 'ABORTED',
      });
      expect(getCachedDiscoveryBundle()).toBeNull();
      window.dispatchEvent(new Event('pageshow'));
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 3. Genuine malformed JSON (non-abort) STILL rejects as INVALID_DATA
    const syntaxErrFetch = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    }));
    await expect(loadDiscoveryBundle({ fetchFn: syntaxErrFetch })).rejects.toMatchObject({
      name: 'CatalogueLoadError',
      code: 'INVALID_DATA',
    });

    // 4. Genuine network error STILL rejects as NETWORK_ERROR
    const networkFetch = vi.fn<FetchLike>(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(loadDiscoveryBundle({ fetchFn: networkFetch })).rejects.toMatchObject({
      name: 'CatalogueLoadError',
      code: 'NETWORK_ERROR',
    });

    // 5. Subsequent clean load succeeds after aborted/failed promises are evicted
    const okFetch = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));
    const bundle = await loadDiscoveryBundle({ fetchFn: okFetch });
    expect(bundle.searchIndex.recipeCount).toBe(1);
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

  it('lazily loads, unpacks, validates, and caches matching bundle without loading any recipe chunks', async () => {
    const payloads = makeMockFixtures();
    const fetchSpy = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    const [a, b] = await Promise.all([
      loadMatchingBundle({ fetchFn: fetchSpy }),
      loadMatchingBundle({ fetchFn: fetchSpy }),
    ]);

    expect(a).toBe(b);
    expect(getCachedMatchingBundle()).toBe(a);
    // 7 discovery files + matching-index.json + substitutions.json = 9 fetches; 0 recipe chunks
    expect(fetchSpy).toHaveBeenCalledTimes(9);
    const fetchedUrls = fetchSpy.mock.calls.map(([url]) => url);
    expect(fetchedUrls.some((u) => u.includes('/recipes/recipes-'))).toBe(false);

    // Duplicate ingredient rows, ranges, optional/essential roles preserved
    expect(a.matchingIndex.recipeCount).toBe(1);
    expect(a.matchingIndex.ingredientRowCount).toBe(3);
    expect(a.matchingIndex.recipes[0]?.ingredients).toEqual([
      {
        ingredientId: 'ing-bitter-gourd',
        role: 'essential',
        quantity: 6,
        quantityMax: null,
        unit: null,
        unitNormalized: null,
        quantityType: 'exact',
      },
      {
        ingredientId: 'ing-bitter-gourd',
        role: 'essential',
        quantity: 1,
        quantityMax: 2,
        unit: 'cups',
        unitNormalized: 'cup',
        quantityType: 'range',
      },
      {
        ingredientId: 'ing-bitter-gourd',
        role: 'optional',
        quantity: null,
        quantityMax: null,
        unit: null,
        unitNormalized: null,
        quantityType: 'unspecified',
      },
    ]);
    expect(a.substitutions.approvedSubstitutions).toEqual([]);
  });

  it('rejects malformed matching index and evicts failed load so retry succeeds', async () => {
    const payloads = makeMockFixtures();
    let failMatching = true;
    const fetchSpy = vi.fn<FetchLike>(async (url) => {
      if (url === '/recipe-data/matching-index.json' && failMatching) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            schemaVersion: '1.0.0',
            catalogueVersion: '1.0.0',
            recipeCount: 1,
            ingredientRowCount: 999, // mismatched count
            tupleFields: [
              'ingredientId',
              'role',
              'quantity',
              'quantityMax',
              'unit',
              'unitNormalized',
              'quantityType',
            ],
            recipes: [{ recipeId: 'cb-in-00001', ingredients: [] }],
          }),
        };
      }
      return {
        ok: url in payloads,
        status: url in payloads ? 200 : 404,
        json: async () => payloads[url],
      };
    });

    await expect(loadMatchingBundle({ fetchFn: fetchSpy })).rejects.toMatchObject({
      name: 'CatalogueLoadError',
      code: 'INVALID_DATA',
    });
    expect(getCachedMatchingBundle()).toBeNull();

    failMatching = false;
    const loaded = await loadMatchingBundle({ fetchFn: fetchSpy });
    expect(loaded.matchingIndex.ingredientRowCount).toBe(3);
  });

  it('lazily loads a single recipe by ID, allergen mappings, and substitutions without fetching matching-index.json', async () => {
    const payloads = makeMockFixtures();
    const fetchSpy = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    const [recipe, missing, mappings, subs] = await Promise.all([
      loadRecipeById('cb-in-00001', { fetchFn: fetchSpy }),
      loadRecipeById('cb-in-99999', { fetchFn: fetchSpy }),
      loadAllergenMappings({ fetchFn: fetchSpy }),
      loadSubstitutions({ fetchFn: fetchSpy }),
    ]);

    expect(recipe?.recipeId).toBe('cb-in-00001');
    expect(recipe?.steps[0]?.stepId).toBe('step-1');
    expect(missing).toBeNull();
    expect(mappings.mappings).toHaveLength(1);
    expect(subs.approvedSubstitutions).toEqual([]);
    expect(getCachedAllergenMappings()).toBe(mappings);
    expect(getCachedSubstitutions()).toBe(subs);

    const requestedUrls = fetchSpy.mock.calls.map(([u]) => u);
    expect(requestedUrls).not.toContain('/recipe-data/matching-index.json');
  });

  it('rejects malformed full recipe records inside chunks via strict Zod validation', async () => {
    const payloads = makeMockFixtures();
    payloads['/recipe-data/recipes/recipes-001.json'] = {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      chunkIndex: 1,
      chunkId: 'recipes-001',
      recipeCount: 1,
      firstRecipeId: 'cb-in-00001',
      lastRecipeId: 'cb-in-00001',
      recipes: [{ recipeId: 'cb-in-00001', name: 'Incomplete Recipe Stub' }],
    };

    const fetchSpy = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    await expect(loadRecipeById('cb-in-00001', { fetchFn: fetchSpy })).rejects.toMatchObject({
      name: 'CatalogueLoadError',
      code: 'INVALID_DATA',
    });
  });
});
