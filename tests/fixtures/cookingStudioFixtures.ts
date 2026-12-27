import type { CookingSessionRecipeSnapshot, SnapshotStep, SnapshotTask } from '@/database/types';
import type { FullCatalogueRecipe } from '@/types/catalogue';

/**
 * Synthetic multi-task, parallel, diamond-DAG, timed, and legacy-v1 fixtures strictly
 * isolated under tests/ so the immutable source CSV and curated catalogue chunks are never touched.
 */
export function buildDiamondDagTasks(): SnapshotTask[] {
  return [
    {
      taskId: 'task-prep-base',
      stepId: 'step-1',
      order: 1,
      dependsOn: [],
      durationSeconds: 180,
      durationSource: 'extracted',
    },
    {
      taskId: 'task-simmer-gravy',
      stepId: 'step-2',
      order: 2,
      dependsOn: ['task-prep-base'],
      durationSeconds: 300,
      durationSource: 'extracted',
    },
    {
      taskId: 'task-toast-spices',
      stepId: 'step-3',
      order: 3,
      dependsOn: ['task-prep-base'],
      durationSeconds: 120,
      durationSource: 'extracted',
    },
    {
      taskId: 'task-combine-finish',
      stepId: 'step-4',
      order: 4,
      dependsOn: ['task-simmer-gravy', 'task-toast-spices'],
      durationSeconds: null,
      durationSource: 'unspecified',
    },
  ];
}

export function buildDiamondDagSteps(): SnapshotStep[] {
  return [
    {
      stepId: 'step-1',
      order: 1,
      text: 'Chop onions, tomatoes, and ginger finely and heat ghee in a heavy pan.',
      durationSeconds: 180,
      durationSource: 'extracted',
    },
    {
      stepId: 'step-2',
      order: 2,
      text: 'Simmer tomato-onion base on medium heat until oil separates.',
      durationSeconds: 300,
      durationSource: 'extracted',
    },
    {
      stepId: 'step-3',
      order: 3,
      text: 'In a small pan, dry-toast whole cumin and coriander seeds until fragrant.',
      durationSeconds: 120,
      durationSource: 'extracted',
    },
    {
      stepId: 'step-4',
      order: 4,
      text: 'Fold toasted spices and paneer into the simmering gravy and finish with kasuri methi.',
      durationSeconds: null,
      durationSource: 'unspecified',
    },
  ];
}

export function buildMultiRootParallelTasks(): SnapshotTask[] {
  return [
    {
      taskId: 'task-boil-rice',
      stepId: 'step-rice',
      order: 1,
      dependsOn: [],
      durationSeconds: 600,
      durationSource: 'extracted',
    },
    {
      taskId: 'task-temper-dal',
      stepId: 'step-dal',
      order: 2,
      dependsOn: [],
      durationSeconds: 240,
      durationSource: 'extracted',
    },
    {
      taskId: 'task-plate-meal',
      stepId: 'step-plate',
      order: 3,
      dependsOn: ['task-boil-rice', 'task-temper-dal'],
      durationSeconds: null,
      durationSource: 'unspecified',
    },
  ];
}

export function buildSyntheticFullRecipe(
  overrides: Partial<FullCatalogueRecipe> = {},
): FullCatalogueRecipe {
  const steps = buildDiamondDagSteps();
  const tasks = buildDiamondDagTasks();

  return {
    recipeId: 'cb-in-99001',
    catalogueVersion: '1.0.0',
    name: 'Synthetic Parallel Paneer Masala',
    description: 'Synthetic multi-task diamond DAG recipe for automated verification.',
    prepTimeMins: 15,
    cookTimeMins: 25,
    totalTimeMins: 40,
    servings: 4,
    difficulty: 'Medium',
    quickEasyBucket: '30_to_45',
    image: {
      type: 'placeholder',
      sourceImageAvailable: false,
      placeholderKey: 'north-indian',
    },
    cuisine: {
      rawLabel: 'North Indian Recipes',
      displayLabel: 'North Indian Recipes',
      topLevelGroup: 'Indian',
      reviewFlag: 'verified',
    },
    course: {
      rawLabel: 'Main Course',
      displayLabel: 'Main Course',
      isDietLikeSourceLabel: false,
    },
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
        displayName: 'Paneer',
        normalizedName: 'paneer',
        originalText: '200 grams paneer, cubed',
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
        displayName: 'Salt',
        normalizedName: 'salt',
        originalText: '1 tsp salt, or to taste',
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
        ingredientId: 'ing-coconut-milk',
        categoryId: 'cat-dairy',
        resolutionStatus: 'mapped',
        displayName: 'Coconut Milk',
        normalizedName: 'coconut milk',
        originalText: '1 cup coconut milk',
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
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: false,
      canGuaranteeAllergySafety: false,
    },
    stepSplitBasis: 'explicit_numbered_steps',
    steps: steps.map((s, idx) => ({
      stepId: s.stepId,
      order: s.order,
      text: s.text,
      durationSeconds: s.durationSeconds,
      durationSource: s.durationSource,
      warnings: idx === 2 ? ['Hot oil may splatter when adding whole spices.'] : [],
      tips: idx === 0 ? ['Soak paneer cubes in warm water for 10 minutes to keep them soft.'] : [],
      ingredientReferences: [],
    })),
    tasks,
    source: {
      Srno: '99001',
      RecipeName: 'पनीर मसाला',
      TranslatedRecipeName: 'Synthetic Parallel Paneer Masala',
      Ingredients: '200 grams paneer, 1 tsp salt, 1 cup coconut milk',
      TranslatedIngredients: '200 grams paneer, cubed, 1 tsp salt, 1 cup coconut milk',
      PrepTimeInMins: '15',
      CookTimeInMins: '25',
      TotalTimeInMins: '40',
      Servings: '4',
      Cuisine: 'North Indian Recipes',
      Course: 'Main Course',
      Diet: 'Vegetarian',
      Instructions: 'प्याज, टमाटर और अदरक बारीक काट लें और घी गरम करें।',
      TranslatedInstructions: steps.map((s) => `${s.order}. ${s.text}`).join('\n'),
      URL: 'https://example.invalid/synthetic-paneer-masala',
    },
    sourceTraceability: {
      sourceSrno: 99001,
      sourceUrl: 'https://example.invalid/synthetic-paneer-masala',
      sourceOrigin: 'synthetic_test_fixture',
      qualificationStatus: 'Approved',
      auditFlags: [],
      duplicateCanonicalForSrnos: [],
    },
    ...overrides,
  };
}

/** Legacy v1 snapshot intentionally omitting all 5 S7-D6 optional metadata fields. */
export function buildLegacyV1Snapshot(
  overrides: Partial<CookingSessionRecipeSnapshot> = {},
): CookingSessionRecipeSnapshot {
  return {
    snapshotVersion: 1,
    catalogueVersion: '1.0.0',
    recipeId: 'cb-in-99001',
    name: 'Legacy Snapshot Paneer Masala',
    description: 'Legacy v1 snapshot without S7-D6 optional metadata.',
    cuisineDisplay: 'North Indian Recipes',
    courseDisplay: 'Main Course',
    baseServings: 4,
    selectedServings: 4,
    ingredients: [
      {
        position: 1,
        ingredientId: 'ing-paneer',
        displayName: 'Paneer',
        originalText: '200 grams paneer',
        quantity: 200,
        quantityMax: null,
        unit: 'grams',
        unitNormalized: 'g',
        quantityType: 'exact',
        prepNote: null,
        role: 'essential',
      },
      {
        position: 2,
        ingredientId: 'ing-salt',
        displayName: 'Salt',
        originalText: '1 tsp salt',
        quantity: 1,
        quantityMax: null,
        unit: 'tsp',
        unitNormalized: 'tsp',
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
    sourceInstructions: {
      rawOriginal: 'Cook paneer with spices.',
      rawTranslated: 'Cook paneer with spices.',
    },
    steps: buildDiamondDagSteps(),
    tasks: buildDiamondDagTasks(),
    warnings: [],
    tips: [],
    ...overrides,
  };
}
