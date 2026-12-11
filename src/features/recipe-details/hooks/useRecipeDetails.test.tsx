import 'fake-indexeddb/auto';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDatabase,
  createFavouritesRepository,
  createPersonalNotesRepository,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { resetCatalogueLoaderCache, type FetchLike } from '@/services/catalogue';
import { inspectLocalPersonalRecordsForRecipe, useRecipeDetails } from './useRecipeDetails';

function makeMinimalLoaderPayloads(): Record<string, unknown> {
  return {
    '/recipe-data/manifest.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      catalogueContentSha256: 'abc',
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
      searchIndex: { path: 'search-index.json', recipeCount: 1, sha256: 's', byteSize: 10 },
      matchingIndex: {
        path: 'matching-index.json',
        recipeCount: 1,
        ingredientRowCount: 1,
        sha256: 'm',
        byteSize: 10,
      },
      chunks: [
        {
          chunkId: 'recipes-001',
          path: 'recipes/recipes-001.json',
          recipeCount: 1,
          firstRecipeId: 'cb-in-00001',
          lastRecipeId: 'cb-in-00001',
          sha256: 'c',
          byteSize: 10,
        },
      ],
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
      categories: [{ categoryId: 'cat-vegetables', displayName: 'Vegetables' }],
      ingredients: [
        {
          ingredientId: 'ing-bitter-gourd',
          canonicalName: 'Bitter Gourd',
          normalizedName: 'bitter gourd',
          categoryId: 'cat-vegetables',
          primaryLanguage: 'en',
          aliases: [],
          distinctFrom: [],
        },
      ],
    },
    '/recipe-data/ingredients/normalization_mappings.json': {
      schemaVersion: '1.0.0',
      aliasToIngredient: [],
      ambiguousOrCompoundTerms: [],
    },
    '/recipe-data/ingredients/substitutions.json': {
      schemaVersion: '1.0.0',
      policy: 'Approved only',
      approvedSubstitutions: [],
    },
    '/recipe-data/metadata/cuisines.json': {
      schemaVersion: '1.0.0',
      topLevelGroups: [
        { groupId: 'g1', name: 'Indian', sourceRowCount: 1, approvedPoolRowCount: 1 },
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
      allergens: [],
    },
    '/recipe-data/allergens/ingredient_allergen_mappings.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer: 'Cannot guarantee allergy safety.',
      runtimeInterpretationRules: {},
      unresolvedAllergenPolicyNotes: [],
      mappings: [],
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
              originalText: '6 Karela',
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
}

describe('useRecipeDetails (S6-D7)', () => {
  let database: CookingBuddyDatabase;

  beforeEach(async () => {
    resetCatalogueLoaderCache();
    database = createDatabase(`test_recipe_details_${Math.random().toString(36).slice(2)}`);
    await initializeDatabase(database);
  });

  afterEach(async () => {
    resetCatalogueLoaderCache();
    await database.delete();
  });

  it('distinguishes invalid/malformed IDs (not_found) from valid missing IDs (unavailable) and preserves active + soft-deleted personal records', async () => {
    const payloads = makeMinimalLoaderPayloads();
    const fetchFn = vi.fn<FetchLike>(async (url) => ({
      ok: url in payloads,
      status: url in payloads ? 200 : 404,
      json: async () => payloads[url],
    }));

    // 1. Malformed ID with zero local data -> not_found
    const { result: notFoundResult } = renderHook(() =>
      useRecipeDetails('not-a-valid-id', { database, loaderOptions: { fetchFn } }),
    );
    await waitFor(() => expect(notFoundResult.current.status).toBe('not_found'));

    // 2. Valid catalogue-format ID missing from catalogue, with active note + soft-deleted favourite -> unavailable
    const favRepo = createFavouritesRepository(database);
    const notesRepo = createPersonalNotesRepository(database);
    await favRepo.addFavourite('cb-in-99999');
    await favRepo.removeFavourite('cb-in-99999', 1);
    await notesRepo.createNote('cb-in-99999', 'Grandmother family variation');

    const { result: unavailableResult } = renderHook(() =>
      useRecipeDetails('cb-in-99999', { database, loaderOptions: { fetchFn } }),
    );
    await waitFor(() => expect(unavailableResult.current.status).toBe('unavailable'));
    if (unavailableResult.current.status === 'unavailable') {
      expect(unavailableResult.current.localRecords.activeNotesCount).toBe(1);
      expect(unavailableResult.current.localRecords.softDeletedRecordsCount).toBe(1);
    }

    // Confirm zero automatic orphan cleanup occurred
    const afterInspect = await inspectLocalPersonalRecordsForRecipe(database, 'cb-in-99999');
    expect(afterInspect.totalRecordsCount).toBe(2);
  });
});
