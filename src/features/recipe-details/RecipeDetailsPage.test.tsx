import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvider } from '@/app/providers/DatabaseProvider';
import {
  createCookingSessionsRepository,
  createDatabase,
  createFavouritesRepository,
  createPersonalNotesRepository,
  createPersonalRatingsRepository,
  createSettingsRepository,
  initializeDatabase,
  type CookingBuddyDatabase,
} from '@/database';
import { resetWhatCanICookSessionState, useWhatCanICook } from '@/hooks/useWhatCanICook';
import { resetCatalogueLoaderCache } from '@/services/catalogue';
import { UNABLE_TO_VERIFY_QUANTITY_MESSAGE } from '@/services/ingredients';
import { RecipeDetailsPage } from './RecipeDetailsPage';

function makeFixtures() {
  const manifest = {
    schemaVersion: '1.0.0',
    catalogueVersion: '1.0.0',
    catalogueContentSha256: 'abc',
    counts: {
      sourceTotal: 6871,
      approvedPoolTotal: 5705,
      selectedCatalogueTotal: 2,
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
    searchIndex: { path: 'search-index.json', recipeCount: 2, sha256: 's', byteSize: 10 },
    matchingIndex: {
      path: 'matching-index.json',
      recipeCount: 2,
      ingredientRowCount: 5,
      sha256: 'm',
      byteSize: 10,
    },
    chunks: [
      {
        chunkId: 'recipes-001',
        path: 'recipes/recipes-001.json',
        recipeCount: 2,
        firstRecipeId: 'cb-in-00001',
        lastRecipeId: 'cb-in-00148',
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
  };

  const payloads: Record<string, unknown> = {
    '/recipe-data/manifest.json': manifest,
    '/recipe-data/search-index.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      recipeCount: 2,
      recipes: [
        {
          recipeId: 'cb-in-00001',
          chunkId: 'recipes-001',
          name: 'Paneer Coconut Curry',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'North Indian Recipes',
          courseDisplay: 'Lunch',
          isDietLikeCourse: false,
          totalTimeMins: 35,
          difficulty: 'Medium',
          quickEasyBucket: '30_to_45',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-paneer', 'ing-salt', 'ing-asafoetida', 'ing-coconut-milk'],
          verifiedAllergenIds: ['alg-dairy'],
          needsReviewAllergenIds: ['alg-gluten'],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
        {
          recipeId: 'cb-in-00148',
          chunkId: 'recipes-001',
          name: 'Maa Ki Dal (Recipe)',
          cuisineGroup: 'Indian',
          cuisineDisplay: 'North Indian Recipes',
          courseDisplay: 'Dinner',
          isDietLikeCourse: false,
          totalTimeMins: 60,
          difficulty: 'Hard',
          quickEasyBucket: 'over_45',
          placeholderKey: 'placeholder-indian',
          ingredientIds: ['ing-paneer'],
          verifiedAllergenIds: ['alg-dairy'],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
        },
      ],
    },
    '/recipe-data/ingredients/dictionary.json': {
      schemaVersion: '1.0.0',
      assumesStaplesAvailable: false,
      categories: [
        { categoryId: 'cat-dairy', displayName: 'Dairy' },
        { categoryId: 'cat-spices', displayName: 'Spices & Masalas' },
        { categoryId: 'cat-liquids', displayName: 'Water & Beverages' },
      ],
      ingredients: [
        {
          ingredientId: 'ing-paneer',
          canonicalName: 'Paneer',
          normalizedName: 'paneer',
          categoryId: 'cat-dairy',
          primaryLanguage: 'en',
          aliases: [],
          distinctFrom: [],
        },
        {
          ingredientId: 'ing-salt',
          canonicalName: 'Salt',
          normalizedName: 'salt',
          categoryId: 'cat-spices',
          primaryLanguage: 'en',
          aliases: [],
          distinctFrom: [],
        },
        {
          ingredientId: 'ing-asafoetida',
          canonicalName: 'Asafoetida',
          normalizedName: 'asafoetida',
          categoryId: 'cat-spices',
          primaryLanguage: 'en',
          aliases: [{ alias: 'hing', normalized: 'hing', language: 'hi' }],
          distinctFrom: [],
        },
        {
          ingredientId: 'ing-coconut-milk',
          canonicalName: 'Coconut Milk',
          normalizedName: 'coconut milk',
          categoryId: 'cat-liquids',
          primaryLanguage: 'en',
          aliases: [],
          distinctFrom: [],
        },
      ],
    },
    '/recipe-data/ingredients/normalization_mappings.json': {
      schemaVersion: '1.0.0',
      aliasToIngredient: [
        {
          normalizedAlias: 'paneer',
          displayAlias: 'Paneer',
          ingredientId: 'ing-paneer',
          canonicalName: 'Paneer',
          language: 'en',
          isCanonical: true,
        },
      ],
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
        { groupId: 'g1', name: 'Indian', sourceRowCount: 2, approvedPoolRowCount: 2 },
      ],
      rawCuisineMappings: [
        {
          rawLabel: 'North Indian Recipes',
          normalizedDisplay: 'North Indian Recipes',
          topLevelGroup: 'Indian',
          reviewFlag: 'standard',
        },
      ],
    },
    '/recipe-data/metadata/courses.json': {
      schemaVersion: '1.0.0',
      courses: [{ rawLabel: 'Lunch', courseId: 'course-lunch', isDietLikeSourceLabel: false }],
    },
    '/recipe-data/allergens/allergens.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer:
        'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.',
      allergens: [
        { allergenId: 'alg-dairy', displayName: 'Milk & Dairy', description: 'Milk products.' },
        { allergenId: 'alg-gluten', displayName: 'Wheat & Gluten', description: 'Wheat products.' },
      ],
    },
    '/recipe-data/allergens/ingredient_allergen_mappings.json': {
      schemaVersion: '1.0.0',
      safetyDisclaimer:
        'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.',
      runtimeInterpretationRules: {
        verified: 'Confirmed listed allergen source.',
        needs_review: 'Verify product label.',
      },
      unresolvedAllergenPolicyNotes: [
        {
          topic: 'coconut_allergen_classification',
          affectedIngredientIds: ['ing-coconut-milk'],
          status: 'unresolved_policy_note',
          policy:
            'Coconut is not classified as a tree nut (alg-tree-nuts) in Cooking Buddy V1.0. Users avoiding coconut can record it via disliked ingredients.',
        },
      ],
      mappings: [
        {
          ingredientId: 'ing-paneer',
          allergenId: 'alg-dairy',
          verificationStatus: 'verified',
          basis: 'direct_ingredient',
          evidenceNote: 'Paneer is a dairy cheese.',
        },
        {
          ingredientId: 'ing-asafoetida',
          allergenId: 'alg-gluten',
          verificationStatus: 'needs_review',
          basis: 'compound_formulation',
          evidenceNote: 'Compounded hing often contains wheat flour.',
        },
      ],
    },
    '/recipe-data/recipes/recipes-001.json': {
      schemaVersion: '1.0.0',
      catalogueVersion: '1.0.0',
      chunkIndex: 1,
      chunkId: 'recipes-001',
      recipeCount: 2,
      firstRecipeId: 'cb-in-00001',
      lastRecipeId: 'cb-in-00148',
      recipes: [
        {
          recipeId: 'cb-in-00001',
          catalogueVersion: '1.0.0',
          source: {
            Srno: '1',
            RecipeName: 'Paneer Coconut Curry',
            TranslatedRecipeName: 'Paneer Coconut Curry',
            Ingredients: '200 grams Paneer, 1 tsp Salt',
            TranslatedIngredients: '200 grams Paneer, 1 tsp Salt',
            PrepTimeInMins: '10',
            CookTimeInMins: '25',
            TotalTimeInMins: '35',
            Servings: '4',
            Cuisine: 'North Indian Recipes',
            Course: 'Lunch',
            Diet: 'Vegetarian',
            Instructions: 'Simmer paneer with coconut milk and spices until fragrant.',
            TranslatedInstructions: 'Simmer paneer with coconut milk and spices until fragrant.',
            URL: 'https://example.com/paneer-coconut-curry',
          },
          name: 'Paneer Coconut Curry',
          description: null,
          prepTimeMins: 10,
          cookTimeMins: 25,
          totalTimeMins: 35,
          servings: 4,
          difficulty: 'Medium',
          quickEasyBucket: '30_to_45',
          image: {
            type: 'placeholder',
            sourceImageAvailable: false,
            placeholderKey: 'placeholder-indian',
          },
          cuisine: {
            rawLabel: 'North Indian Recipes',
            displayLabel: 'North Indian Recipes',
            topLevelGroup: 'Indian',
            reviewFlag: 'standard',
          },
          course: { rawLabel: 'Lunch', displayLabel: 'Lunch', isDietLikeSourceLabel: false },
          dietProvenance: {
            rawLabel: 'Vegetarian',
            dietaryFilteringEnabled: false,
            isVerifiedClaim: false,
          },
          ingredients: [
            {
              position: 1,
              ingredientId: 'ing-paneer',
              categoryId: 'cat-dairy',
              resolutionStatus: 'mapped',
              originalText: '200 grams Paneer - cubed',
              displayName: 'Paneer',
              normalizedName: 'paneer',
              quantity: 200,
              quantityMax: null,
              unit: 'grams',
              unitNormalized: 'g',
              quantityType: 'exact',
              prepNote: 'cubed',
              role: 'essential',
            },
            {
              position: 2,
              ingredientId: 'ing-salt',
              categoryId: 'cat-spices',
              resolutionStatus: 'mapped',
              originalText: '1 tsp Salt',
              displayName: 'Salt',
              normalizedName: 'salt',
              quantity: 1,
              quantityMax: null,
              unit: 'tsp',
              unitNormalized: 'tsp',
              quantityType: 'exact',
              prepNote: null,
              role: 'essential',
            },
            {
              position: 3,
              ingredientId: 'ing-asafoetida',
              categoryId: 'cat-spices',
              resolutionStatus: 'mapped',
              originalText: '1 pinch Asafoetida (hing)',
              displayName: 'Asafoetida',
              normalizedName: 'asafoetida',
              quantity: 1,
              quantityMax: null,
              unit: 'pinch',
              unitNormalized: 'pinch',
              quantityType: 'approximate',
              prepNote: null,
              role: 'essential',
            },
            {
              position: 4,
              ingredientId: 'ing-coconut-milk',
              categoryId: 'cat-liquids',
              resolutionStatus: 'mapped',
              originalText: '1 cup Coconut Milk',
              displayName: 'Coconut Milk',
              normalizedName: 'coconut milk',
              quantity: 1,
              quantityMax: null,
              unit: 'cup',
              unitNormalized: 'cup',
              quantityType: 'exact',
              prepNote: null,
              role: 'optional',
            },
          ],
          allergenInfo: {
            verifiedAllergenIds: ['alg-dairy'],
            needsReviewAllergenIds: ['alg-gluten'],
            hasUnresolvedOrAmbiguousIngredients: false,
            canGuaranteeAllergySafety: false,
          },
          stepSplitBasis: 'single_unsplit_block',
          steps: [
            {
              stepId: 'step-1',
              order: 1,
              text: 'Simmer paneer with coconut milk and spices until fragrant.',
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
            sourceUrl: 'https://example.com/paneer-coconut-curry',
            sourceOrigin: 'english_original',
            qualificationStatus: 'Approved',
            auditFlags: [],
            duplicateCanonicalForSrnos: [],
          },
        },
        {
          recipeId: 'cb-in-00148',
          catalogueVersion: '1.0.0',
          source: {
            Srno: '148',
            RecipeName: 'माँ की दाल रेसिपी - Maa Ki Dal (Recipe In Hindi)',
            TranslatedRecipeName: 'Maa Ki Dal (Recipe)',
            Ingredients: '200 grams Paneer',
            TranslatedIngredients: '200 grams Paneer',
            PrepTimeInMins: '15',
            CookTimeInMins: '45',
            TotalTimeInMins: '60',
            Servings: '4',
            Cuisine: 'North Indian Recipes',
            Course: 'Dinner',
            Diet: 'Vegetarian',
            Instructions: 'माँ की दाल बनाने के लिए दाल को भिगो दें।',
            TranslatedInstructions: 'To make Maa Ki Dal, soak the lentils first.',
            URL: 'https://example.com/maa-ki-dal',
          },
          name: 'Maa Ki Dal (Recipe)',
          description: null,
          prepTimeMins: 15,
          cookTimeMins: 45,
          totalTimeMins: 60,
          servings: 4,
          difficulty: 'Hard',
          quickEasyBucket: 'over_45',
          image: {
            type: 'placeholder',
            sourceImageAvailable: false,
            placeholderKey: 'placeholder-indian',
          },
          cuisine: {
            rawLabel: 'North Indian Recipes',
            displayLabel: 'North Indian Recipes',
            topLevelGroup: 'Indian',
            reviewFlag: 'standard',
          },
          course: { rawLabel: 'Dinner', displayLabel: 'Dinner', isDietLikeSourceLabel: false },
          dietProvenance: {
            rawLabel: 'Vegetarian',
            dietaryFilteringEnabled: false,
            isVerifiedClaim: false,
          },
          ingredients: [
            {
              position: 1,
              ingredientId: 'ing-paneer',
              categoryId: 'cat-dairy',
              resolutionStatus: 'mapped',
              originalText: '200 grams Paneer',
              displayName: 'Paneer',
              normalizedName: 'paneer',
              quantity: 200,
              quantityMax: null,
              unit: 'grams',
              unitNormalized: 'g',
              quantityType: 'exact',
              prepNote: null,
              role: 'essential',
            },
          ],
          allergenInfo: {
            verifiedAllergenIds: ['alg-dairy'],
            needsReviewAllergenIds: [],
            hasUnresolvedOrAmbiguousIngredients: false,
            canGuaranteeAllergySafety: false,
          },
          stepSplitBasis: 'single_unsplit_block',
          steps: [
            {
              stepId: 'step-1',
              order: 1,
              text: 'To make Maa Ki Dal, soak the lentils first.',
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
            sourceSrno: 148,
            sourceUrl: 'https://example.com/maa-ki-dal',
            sourceOrigin: 'hindi_translated',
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

describe('RecipeDetailsPage (Blueprint §5.4; S6-D1..S6-D11)', () => {
  let database: CookingBuddyDatabase;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    resetCatalogueLoaderCache();
    resetWhatCanICookSessionState();
    database = createDatabase(`test_recipe_page_${Math.random().toString(36).slice(2)}`);
    await initializeDatabase(database);

    const payloads = makeFixtures();
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      return {
        ok: url in payloads,
        status: url in payloads ? 200 : 404,
        json: async () => payloads[url],
      } as Response;
    });
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    resetCatalogueLoaderCache();
    resetWhatCanICookSessionState();
    await database.delete();
  });

  function renderPageAt(initialEntry: string) {
    const router = createMemoryRouter(
      [
        { path: '/recipes/:recipeId', element: <RecipeDetailsPage /> },
        { path: '/recipes/:recipeId/cook', element: <div data-testid="studio-route">Studio</div> },
        { path: '/what-can-i-cook', element: <div>What Can I Cook</div> },
        { path: '/settings/allergies', element: <div>Allergies Settings</div> },
        { path: '/cookbook', element: <div>Cookbook</div> },
        { path: '/', element: <div>Explore</div> },
        { path: '/search', element: <div>Search</div> },
      ],
      { initialEntries: [initialEntry] },
    );

    return {
      router,
      ...render(
        <DatabaseProvider database={database}>
          <RouterProvider router={router} />
        </DatabaseProvider>,
      ),
    };
  }

  it('renders the 4 approved sections, scales servings (1–100) while retaining nonlinear salt with generic guidance, shows verified vs needs_review allergies + coconut note + separate dislikes, and enforces V1.0 exclusions', async () => {
    const user = userEvent.setup();
    const settingsRepo = createSettingsRepository(database);
    const ratingsRepo = createPersonalRatingsRepository(database);

    // Seed dairy allergy (verified conflict), gluten allergy (needs_review uncertainty),
    // coconut milk as D02 dislike, and a private personal rating of 5
    await settingsRepo.addAllergy({ allergenId: 'alg-dairy', severity: 'severe' });
    await settingsRepo.addAllergy({ allergenId: 'alg-gluten', severity: 'moderate' });
    const prefs = await settingsRepo.getPreferences();
    await settingsRepo.updatePreferences(prefs.revision, {
      defaultServings: 2,
      dislikedIngredients: [
        {
          id: 'dislike-coco',
          kind: 'canonical',
          ingredientId: 'ing-coconut-milk',
          displayName: 'Coconut Milk',
          normalizedKey: 'coconut milk',
        },
      ],
    });
    await ratingsRepo.setRating('cb-in-00001', 5);

    // Invalid ?servings=999 must fall back to recipe.servings (4) per S6-D2
    renderPageAt('/recipes/cb-in-00001?servings=999');

    await expect(
      screen.findByRole('heading', { name: 'Paneer Coconut Curry', level: 1 }),
    ).resolves.toBeInTheDocument();

    // 4 sticky navigation links in exact order
    const nav = screen.getByRole('navigation', { name: 'Recipe sections' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Overview', 'Ingredients', 'Allergy Information', 'Instructions']);

    // Zero Nutrition, Equipment, or Shopping List UI (Blueprint §2.1, §5.4)
    expect(screen.queryByText(/nutrition facts/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/equipment/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/add to shopping list/i)).not.toBeInTheDocument();

    // Private rating shown read-only (S6-D9)
    await expect(screen.findByText('Your rating: 5/5')).resolves.toBeInTheDocument();
    expect(screen.getByText('(Private)')).toBeInTheDocument();

    // Confirmed conflict vs needs_review uncertainty + coconut note + disclaimer (S6-D5)
    await expect(
      screen.findByText(/Confirmed Allergy Conflict Detected/i),
    ).resolves.toBeInTheDocument();
    expect(
      screen.getByText(/Incomplete Allergy Information — Verify Product Labels/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Coconut note/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot guarantee allergy safety/i)).toBeInTheDocument();

    // Neutral D02 disliked notice kept separate from Allergy Information
    expect(screen.getByText(/Contains ingredient\(s\) on your disliked list/i)).toBeInTheDocument();

    // Increase servings from 4 -> 8 (click + four times)
    const incBtn = screen.getByRole('button', { name: 'Increase servings' });
    for (let i = 0; i < 4; i++) {
      await user.click(incBtn);
    }

    // Paneer doubled: 200 -> 400 grams with original secondary info
    expect(screen.getByText('400 grams')).toBeInTheDocument();
    expect(screen.getByText('Original authored quantity: 200 grams')).toBeInTheDocument();

    // Both Salt and Asafoetida (cat-spices) retained original quantities with generic guidance (S6-D3)
    expect(
      screen.getAllByText(/General guidance: Adjust to taste \(original quantity retained\)/i),
    ).toHaveLength(2);
    expect(
      screen.getByText(/General cooking guidance \(not from the recipe author\)/i),
    ).toBeInTheDocument();

    // Start Cooking CTA carries updated ?servings=8 handoff (S6-D10)
    const startLink = screen.getByRole('link', { name: /Start Cooking/i });
    expect(startLink).toHaveAttribute('href', '/recipes/cb-in-00001/cook?servings=8');

    // Global defaultServings remains completely untouched (2)
    expect((await settingsRepo.getPreferences()).defaultServings).toBe(2);
  });

  it('supports Hindi-original / English-translation toggle on translated recipes and CC0 provenance disclosure (S6-D6)', async () => {
    const user = userEvent.setup();
    renderPageAt('/recipes/cb-in-00148');

    await expect(
      screen.findByRole('heading', { name: 'Maa Ki Dal (Recipe)', level: 1 }),
    ).resolves.toBeInTheDocument();

    expect(screen.getByText(/To make Maa Ki Dal, soak the lentils first\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Original Source (Hindi)' }));
    expect(screen.getByText(/माँ की दाल बनाने के लिए दाल को भिगो दें।/)).toBeInTheDocument();

    // Source & Provenance disclosure cites CC0 1.0 and marks Diet as unverified
    expect(screen.getByText(/CC0 1\.0 Public Domain/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Unverified source label preserved for provenance only/i),
    ).toBeInTheDocument();
  });

  it('supports independent Save to Cookbook collections, plain-text Personal Notes with unsaved-change protection, and Resume Cooking handoff', async () => {
    const user = userEvent.setup();
    const sessionsRepo = createCookingSessionsRepository(database);
    const favRepo = createFavouritesRepository(database);

    const session = await sessionsRepo.startSession({
      recipeId: 'cb-in-00001',
      servings: 6,
      recipeSnapshot: {
        snapshotVersion: 1,
        catalogueVersion: '1.0.0',
        recipeId: 'cb-in-00001',
        name: 'Paneer Coconut Curry',
        description: null,
        cuisineDisplay: 'North Indian Recipes',
        courseDisplay: 'Lunch',
        baseServings: 4,
        selectedServings: 6,
        ingredients: [
          {
            position: 1,
            ingredientId: 'ing-paneer',
            displayName: 'Paneer',
            originalText: '200 grams Paneer',
            quantity: 200,
            quantityMax: null,
            unit: 'grams',
            unitNormalized: 'g',
            quantityType: 'exact',
            prepNote: null,
            role: 'essential',
          },
        ],
        allergenInfo: {
          verifiedAllergenIds: ['alg-dairy'],
          needsReviewAllergenIds: [],
          hasUnresolvedOrAmbiguousIngredients: false,
          canGuaranteeAllergySafety: false,
        },
        sourceInstructions: { rawOriginal: 'Cook.', rawTranslated: 'Cook.' },
        steps: [
          {
            stepId: 'step-1',
            order: 1,
            text: 'Cook.',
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
        warnings: [],
        tips: [],
      },
    });

    renderPageAt('/recipes/cb-in-00001');
    await expect(
      screen.findByRole('heading', { name: 'Paneer Coconut Curry', level: 1 }),
    ).resolves.toBeInTheDocument();

    // Resume Cooking handoff uses ?sessionId=... (S6-D10)
    const resumeLink = await screen.findByRole('link', { name: /Resume Cooking/i });
    expect(resumeLink).toHaveAttribute(
      'href',
      `/recipes/cb-in-00001/cook?sessionId=${session.sessionId}`,
    );

    // Save to Cookbook: create collection inline -> must NOT auto-favourite (S6-D8)
    await user.click(screen.getByRole('button', { name: /Save to Cookbook/i }));
    await user.type(screen.getByLabelText(/Collection name/i), 'Weekend Specials');
    await user.click(screen.getByRole('button', { name: 'Create & Add Recipe' }));

    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: /Weekend Specials/i })).toBeChecked(),
    );
    expect(await favRepo.getByRecipeId('cb-in-00001')).toBeUndefined();

    // Close Save to Cookbook panel
    await user.keyboard('{Escape}');

    // Personal Notes: create plain-text note with XSS-like text rendered safely, then test unsaved-change guard
    await user.click(screen.getByRole('button', { name: /Personal Notes/i }));
    const noteInput = screen.getByLabelText('Add a note');
    await user.type(noteInput, '<script>alert("xss")</script> Extra curry leaves');
    await user.click(screen.getByRole('button', { name: 'Save Note' }));

    await expect(
      screen.findByText('<script>alert("xss")</script> Extra curry leaves'),
    ).resolves.toBeInTheDocument();
    await waitFor(() => {
      const textarea = screen.getByLabelText('Add a note');
      expect(textarea).toBeEnabled();
      expect(textarea).toHaveValue('');
    });

    // Type an unsaved draft and try closing -> UnsavedChangesDialog must prompt
    await user.type(screen.getByLabelText('Add a note'), 'Unsaved draft text');
    await user.keyboard('{Escape}');
    await expect(screen.findByText('Discard unsaved note?')).resolves.toBeInTheDocument();
  });

  it('displays Recipe Unavailable preserving personal data for valid missing IDs and Not Found for invalid IDs (S6-D7)', async () => {
    const notesRepo = createPersonalNotesRepository(database);
    const favRepo = createFavouritesRepository(database);
    await favRepo.addFavourite('cb-in-99999');
    await notesRepo.createNote('cb-in-99999', 'Preserved note for removed recipe');

    const { unmount } = renderPageAt('/recipes/cb-in-99999');
    await expect(
      screen.findByRole('heading', { name: 'This recipe is currently unavailable' }),
    ).resolves.toBeInTheDocument();
    expect(screen.getByText(/Your Saved Personal Data Is Preserved/i)).toBeInTheDocument();
    await expect(screen.findByText(/1 Personal Note/i)).resolves.toBeInTheDocument();
    unmount();

    // Malformed ID -> Not Found
    renderPageAt('/recipes/not-a-valid-recipe-id');
    await expect(
      screen.findByRole('heading', { name: 'Recipe not found' }),
    ).resolves.toBeInTheDocument();
  });

  it('shows active Detailed Mode Ingredient Analysis and Unable to verify quantity when scaled', async () => {
    // Seed What Can I Cook? in-memory session state via its hook cleanly
    const payloads = makeFixtures();
    const SeedSession = () => {
      const hook = useWhatCanICook({
        discoveryBundle: {
          manifest: payloads['/recipe-data/manifest.json'] as never,
          searchIndex: payloads['/recipe-data/search-index.json'] as never,
          dictionary: payloads['/recipe-data/ingredients/dictionary.json'] as never,
          normalization: payloads['/recipe-data/ingredients/normalization_mappings.json'] as never,
          cuisines: payloads['/recipe-data/metadata/cuisines.json'] as never,
          courses: payloads['/recipe-data/metadata/courses.json'] as never,
          allergens: payloads['/recipe-data/allergens/allergens.json'] as never,
        },
        matchingBundle: null,
        dislikedIngredients: [],
      });
      return (
        <button
          type="button"
          onClick={() => {
            hook.setMode('detailed');
            hook.addCanonical('ing-paneer');
            hook.updateQuantityInput('ing-paneer', '250');
            hook.updateUnit('ing-paneer', 'g');
            hook.addCanonical('ing-salt');
            hook.updateQuantityInput('ing-salt', '1');
            hook.updateUnit('ing-salt', 'tsp');
          }}
        >
          Seed
        </button>
      );
    };

    const user = userEvent.setup();
    const { unmount } = render(<SeedSession />);
    await user.click(screen.getByRole('button', { name: 'Seed' }));
    unmount();

    // Open at ?servings=8 -> Paneer needs 400g (shortage!) and Salt is nonlinear scaled (Unable to verify quantity)
    renderPageAt('/recipes/cb-in-00001?servings=8');
    await expect(
      screen.findByRole('heading', { name: 'Paneer Coconut Curry', level: 1 }),
    ).resolves.toBeInTheDocument();

    expect(screen.getByText('Detailed Mode')).toBeInTheDocument();
    expect(screen.getByText('1 quantity shortage')).toBeInTheDocument();
    expect(
      screen.getAllByText(new RegExp(UNABLE_TO_VERIFY_QUANTITY_MESSAGE)).length,
    ).toBeGreaterThan(0);
  });

  it('UX-D5: renders compact bullet ingredients (no divider lines) and numbered instructions from shared recipe.steps', async () => {
    renderPageAt('/recipes/cb-in-00001');
    await expect(
      screen.findByRole('heading', { name: 'Paneer Coconut Curry', level: 1 }),
    ).resolves.toBeInTheDocument();

    const ingredientList = screen.getByTestId('ingredients-bullet-list');
    expect(ingredientList.className).not.toContain('divide-y');
    expect(within(ingredientList).getAllByRole('listitem')).toHaveLength(4);

    const instructionsList = screen.getByTestId('instructions-numbered-list');
    expect(instructionsList.tagName).toBe('OL');
    expect(within(instructionsList).getAllByRole('listitem').length).toBeGreaterThanOrEqual(1);
  });
});
