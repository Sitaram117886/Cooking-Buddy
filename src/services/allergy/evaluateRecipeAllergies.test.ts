import { describe, expect, it } from 'vitest';
import type { AllergyPreferenceRecord } from '@/database';
import type {
  CatalogueAllergenMappingsFile,
  CatalogueAllergensFile,
  FullCatalogueRecipe,
} from '@/types/catalogue';
import { evaluateRecipeAllergies } from './evaluateRecipeAllergies';

const ALLERGENS_FILE: CatalogueAllergensFile = {
  schemaVersion: '1.0.0',
  safetyDisclaimer:
    'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.',
  allergens: [
    { allergenId: 'alg-dairy', displayName: 'Milk & Dairy', description: 'Milk and dairy.' },
    { allergenId: 'alg-gluten', displayName: 'Wheat & Gluten', description: 'Wheat and gluten.' },
    { allergenId: 'alg-tree-nuts', displayName: 'Tree Nuts', description: 'Tree nuts.' },
    { allergenId: 'alg-peanuts', displayName: 'Peanuts', description: 'Peanuts.' },
  ],
};

const MAPPINGS_FILE: CatalogueAllergenMappingsFile = {
  schemaVersion: '1.0.0',
  safetyDisclaimer: ALLERGENS_FILE.safetyDisclaimer,
  runtimeInterpretationRules: {
    verified: 'Confirmed listed allergen source.',
    needs_review: 'Potential compound/cross-contamination risk.',
  },
  unresolvedAllergenPolicyNotes: [
    {
      topic: 'coconut_allergen_classification',
      affectedIngredientIds: [
        'ing-coconut-fresh',
        'ing-coconut-dry',
        'ing-coconut-milk',
        'ing-coconut-oil',
      ],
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
      evidenceNote: 'Paneer is a fresh dairy cheese.',
    },
    {
      ingredientId: 'ing-asafoetida',
      allergenId: 'alg-gluten',
      verificationStatus: 'needs_review',
      basis: 'compound_formulation',
      evidenceNote: 'Commercial compounded hing frequently uses wheat flour as a carrier.',
    },
    {
      ingredientId: 'ing-cashew',
      allergenId: 'alg-tree-nuts',
      verificationStatus: 'verified',
      basis: 'direct_ingredient',
      evidenceNote: 'Cashews are tree nuts.',
    },
  ],
};

function makeUserAllergy(
  allergenId: string,
  overrides?: Partial<AllergyPreferenceRecord>,
): AllergyPreferenceRecord {
  return {
    allergyId: `algpref_${allergenId}`,
    allergenId,
    severity: 'severe',
    notes: 'Strict avoidance',
    createdAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
    deletedAt: null,
    revision: 1,
    ...overrides,
  };
}

function makeRecipe(
  ingredients: FullCatalogueRecipe['ingredients'],
  allergenInfo: FullCatalogueRecipe['allergenInfo'],
): Pick<FullCatalogueRecipe, 'ingredients' | 'allergenInfo'> {
  return { ingredients, allergenInfo };
}

describe('evaluateRecipeAllergies (Blueprint §14.3, S6-D5)', () => {
  it('flags verified user allergen matches as confirmed_conflict with ingredient attribution and never guarantees safety', () => {
    const recipe = makeRecipe(
      [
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
        {
          position: 2,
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
      ],
      {
        verifiedAllergenIds: ['alg-dairy'],
        needsReviewAllergenIds: ['alg-gluten'],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false,
      },
    );

    const result = evaluateRecipeAllergies(
      recipe,
      [makeUserAllergy('alg-dairy'), makeUserAllergy('alg-gluten', { severity: 'moderate' })],
      ALLERGENS_FILE,
      MAPPINGS_FILE,
    );

    expect(result.status).toBe('confirmed_conflict');
    expect(result.canGuaranteeSafety).toBe(false);
    expect(result.confirmedConflicts).toHaveLength(1);
    expect(result.confirmedConflicts[0]?.allergenId).toBe('alg-dairy');
    expect(result.confirmedConflicts[0]?.userSeverity).toBe('severe');
    expect(result.confirmedConflicts[0]?.verifiedIngredients[0]?.ingredientName).toBe('Paneer');

    // needs_review MUST stay in incompleteWarnings, NEVER confirmedConflicts (S6-D5)
    expect(result.incompleteWarnings).toHaveLength(1);
    expect(result.incompleteWarnings[0]?.allergenId).toBe('alg-gluten');
    expect(result.incompleteWarnings[0]?.needsReviewIngredients[0]?.ingredientName).toBe(
      'Asafoetida',
    );
    expect(result.safetyDisclaimer).toContain('Cross-contamination');
  });

  it('never promotes needs_review mappings to confirmed_conflict', () => {
    const recipe = makeRecipe(
      [
        {
          position: 1,
          ingredientId: 'ing-asafoetida',
          categoryId: 'cat-spices',
          resolutionStatus: 'mapped',
          originalText: '1 pinch Asafoetida',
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
      ],
      {
        verifiedAllergenIds: [],
        needsReviewAllergenIds: ['alg-gluten'],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false,
      },
    );

    const result = evaluateRecipeAllergies(
      recipe,
      [makeUserAllergy('alg-gluten')],
      ALLERGENS_FILE,
      MAPPINGS_FILE,
    );

    expect(result.status).toBe('incomplete_info');
    expect(result.confirmedConflicts).toHaveLength(0);
    expect(result.incompleteWarnings).toHaveLength(1);
    expect(result.canGuaranteeSafety).toBe(false);
  });

  it('returns no_listed_conflict when user has active allergies that do not match listed ingredients', () => {
    const recipe = makeRecipe(
      [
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
      {
        verifiedAllergenIds: ['alg-dairy'],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false,
      },
    );

    const result = evaluateRecipeAllergies(
      recipe,
      [makeUserAllergy('alg-peanuts')],
      ALLERGENS_FILE,
      MAPPINGS_FILE,
    );

    expect(result.status).toBe('no_listed_conflict');
    expect(result.confirmedConflicts).toHaveLength(0);
    expect(result.incompleteWarnings).toHaveLength(0);
    expect(result.allRecipeAllergens).toHaveLength(1);
    expect(result.allRecipeAllergens[0]?.allergenId).toBe('alg-dairy');
    expect(result.canGuaranteeSafety).toBe(false);
  });

  it('handles zero configured allergies while still listing recipe allergens transparently', () => {
    const recipe = makeRecipe(
      [
        {
          position: 1,
          ingredientId: 'ing-cashew',
          categoryId: 'cat-nuts-seeds',
          resolutionStatus: 'mapped',
          originalText: '10 Cashews',
          displayName: 'Cashews',
          normalizedName: 'cashews',
          quantity: 10,
          quantityMax: null,
          unit: null,
          unitNormalized: null,
          quantityType: 'exact',
          prepNote: null,
          role: 'essential',
        },
      ],
      {
        verifiedAllergenIds: ['alg-tree-nuts'],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false,
      },
    );

    const result = evaluateRecipeAllergies(recipe, [], ALLERGENS_FILE, MAPPINGS_FILE);
    expect(result.status).toBe('no_user_allergies');
    expect(result.hasUserAllergies).toBe(false);
    expect(result.allRecipeAllergens).toHaveLength(1);
    expect(result.allRecipeAllergens[0]?.allergenName).toBe('Tree Nuts');
    expect(result.canGuaranteeSafety).toBe(false);
  });

  it('surfaces V1.0 coconut policy note without classifying coconut as a tree nut', () => {
    const recipe = makeRecipe(
      [
        {
          position: 1,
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
          role: 'essential',
        },
      ],
      {
        verifiedAllergenIds: [],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
        canGuaranteeAllergySafety: false,
      },
    );

    const result = evaluateRecipeAllergies(
      recipe,
      [makeUserAllergy('alg-tree-nuts')],
      ALLERGENS_FILE,
      MAPPINGS_FILE,
    );

    expect(result.status).toBe('no_listed_conflict');
    expect(result.confirmedConflicts).toHaveLength(0);
    expect(result.coconutPolicyNote).not.toBeNull();
    expect(result.coconutPolicyNote?.matchedIngredientNames).toEqual(['Coconut Milk']);
    expect(result.coconutPolicyNote?.policy).toContain('not classified as a tree nut');
  });
});
