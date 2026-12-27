import { describe, expect, it } from 'vitest';
import type { AllergyPreferenceRecord } from '@/database/types';
import type {
  CatalogueAllergenMappingsFile,
  CatalogueAllergensFile,
  CatalogueIngredientDictionary,
} from '@/types/catalogue';
import {
  buildLegacyV1Snapshot,
  buildSyntheticFullRecipe,
} from '../../../tests/fixtures/cookingStudioFixtures';
import {
  buildRecipeSnapshot,
  evaluateSnapshotAllergies,
  validateStoredSessionSnapshot,
} from './snapshotBuilder';

const SAMPLE_DICTIONARY: CatalogueIngredientDictionary = {
  schemaVersion: '1.0.0',
  assumesStaplesAvailable: false,
  categories: [
    { categoryId: 'cat-dairy', displayName: 'Dairy', description: 'Milk and dairy products' },
    { categoryId: 'cat-spices', displayName: 'Spices', description: 'Salt and spices' },
  ],
  ingredients: [
    {
      ingredientId: 'ing-paneer',
      canonicalName: 'Paneer',
      normalizedName: 'paneer',
      categoryId: 'cat-dairy',
      primaryLanguage: 'en',
      aliases: [{ alias: 'cottage cheese', normalized: 'cottage cheese', language: 'en' }],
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
      ingredientId: 'ing-coconut-milk',
      canonicalName: 'Coconut Milk',
      normalizedName: 'coconut milk',
      categoryId: 'cat-dairy',
      primaryLanguage: 'en',
      aliases: [],
      distinctFrom: [],
    },
  ],
};

const SAMPLE_ALLERGENS: CatalogueAllergensFile = {
  schemaVersion: '1.0.0',
  safetyDisclaimer: 'Snapshot test disclaimer — cannot guarantee safety.',
  allergens: [
    { allergenId: 'alg-dairy', displayName: 'Dairy / Milk', description: 'Milk products' },
  ],
};

const SAMPLE_MAPPINGS: CatalogueAllergenMappingsFile = {
  schemaVersion: '1.0.0',
  safetyDisclaimer: 'Snapshot test disclaimer — cannot guarantee safety.',
  runtimeInterpretationRules: {
    verified: 'confirmed',
    needs_review: 'uncertain',
    unverified: 'unverified',
    missing: 'not mapped',
  },
  unresolvedAllergenPolicyNotes: [],
  mappings: [
    {
      ingredientId: 'ing-paneer',
      allergenId: 'alg-dairy',
      verificationStatus: 'verified',
      basis: 'Dairy cheese',
      evidenceNote: 'Made from milk.',
    },
  ],
};

describe('snapshotBuilder (D14 & S7-D6)', () => {
  it('captures all 5 approved optional v1 metadata fields and deep-clones source data', () => {
    const recipe = buildSyntheticFullRecipe();
    const snapshot = buildRecipeSnapshot({
      recipe,
      catalogueVersion: '1.0.0',
      selectedServings: 6,
      dictionary: SAMPLE_DICTIONARY,
      allergensFile: SAMPLE_ALLERGENS,
      allergenMappingsFile: SAMPLE_MAPPINGS,
    });

    expect(snapshot.snapshotVersion).toBe(1);
    expect(snapshot.baseServings).toBe(4);
    expect(snapshot.selectedServings).toBe(6);
    expect(snapshot.originalRecipeName).toBe('पनीर मसाला');
    expect(snapshot.hasCoconutIngredient).toBe(true);
    expect(snapshot.ingredients[0]?.categoryId).toBe('cat-dairy');
    expect(snapshot.ingredients[0]?.normalizedName).toBe('paneer');
    expect(snapshot.ingredients[0]?.allergenMatches).toEqual([
      {
        allergenId: 'alg-dairy',
        allergenName: 'Dairy / Milk',
        verificationStatus: 'verified',
        basis: 'Dairy cheese',
        evidenceNote: 'Made from milk.',
      },
    ]);

    // Mutating cloned source fields must never mutate the snapshot
    const mutableIngredients = recipe.ingredients as unknown as Array<{ quantity: number }>;
    const mutableDeps = recipe.tasks[0]!.dependsOn as unknown as string[];
    mutableIngredients[0]!.quantity = 9999;
    mutableDeps.push('mutated');
    expect(snapshot.ingredients[0]?.quantity).toBe(200);
    expect(snapshot.tasks[0]?.dependsOn).toEqual([]);
  });

  it('validates both legacy v1 snapshots (without S7-D6 optional fields) and enhanced v1 snapshots', () => {
    const legacy = buildLegacyV1Snapshot();
    const legacyResult = validateStoredSessionSnapshot(legacy);
    expect(legacyResult.valid).toBe(true);

    const enhanced = buildRecipeSnapshot({
      recipe: buildSyntheticFullRecipe(),
      catalogueVersion: '1.0.0',
      selectedServings: 4,
      dictionary: SAMPLE_DICTIONARY,
      allergensFile: SAMPLE_ALLERGENS,
      allergenMappingsFile: SAMPLE_MAPPINGS,
    });
    const enhancedResult = validateStoredSessionSnapshot(enhanced);
    expect(enhancedResult.valid).toBe(true);
  });

  it('maps recipe.steps[] 1:1 into flat zero-dependency execution units and rejects duplicate stepIds cleanly without throwing', () => {
    expect(validateStoredSessionSnapshot({ snapshotVersion: 99 }).valid).toBe(false);

    const enhanced = buildRecipeSnapshot({
      recipe: buildSyntheticFullRecipe(),
      catalogueVersion: '1.1.0',
      selectedServings: 4,
      dictionary: SAMPLE_DICTIONARY,
      allergensFile: SAMPLE_ALLERGENS,
      allergenMappingsFile: SAMPLE_MAPPINGS,
    });
    expect(enhanced.tasks).toHaveLength(enhanced.steps.length);
    for (let i = 0; i < enhanced.steps.length; i += 1) {
      expect(enhanced.tasks[i]?.taskId).toBe(enhanced.steps[i]?.stepId);
      expect(enhanced.tasks[i]?.dependsOn).toEqual([]);
      expect(enhanced.tasks[i]?.durationSeconds).toBeNull();
    }

    const dupSteps = buildLegacyV1Snapshot({
      steps: [
        {
          stepId: 'step-1',
          order: 1,
          text: 'Step A',
          durationSeconds: null,
          durationSource: 'unspecified',
        },
        {
          stepId: 'step-1',
          order: 2,
          text: 'Step B',
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ],
    });
    const result = validateStoredSessionSnapshot(dupSteps);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.issues[0]).toMatch(/Duplicate step IDs/);
    }
  });

  it('evaluates allergies and coconut policy purely from snapshot without live catalogue files', () => {
    const snapshot = buildRecipeSnapshot({
      recipe: buildSyntheticFullRecipe(),
      catalogueVersion: '1.0.0',
      selectedServings: 4,
      dictionary: SAMPLE_DICTIONARY,
      allergensFile: SAMPLE_ALLERGENS,
      allergenMappingsFile: SAMPLE_MAPPINGS,
    });
    const dairyPref: AllergyPreferenceRecord = {
      allergyId: 'al-1',
      allergenId: 'alg-dairy',
      severity: 'severe',
      notes: 'Avoid milk',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      deletedAt: null,
      revision: 1,
    };

    const evaluation = evaluateSnapshotAllergies(snapshot, [dairyPref]);
    expect(evaluation.status).toBe('confirmed_conflict');
    expect(evaluation.confirmedConflicts).toHaveLength(1);
    expect(evaluation.confirmedConflicts[0]?.allergenName).toBe('Dairy / Milk');
    expect(evaluation.coconutPolicyNote).not.toBeNull();
    expect(evaluation.canGuaranteeSafety).toBe(false);

    // Also works gracefully on legacy v1 snapshots without `allergenMatches`
    const legacyEval = evaluateSnapshotAllergies(buildLegacyV1Snapshot(), [dairyPref]);
    expect(legacyEval.status).toBe('confirmed_conflict');
    expect(legacyEval.canGuaranteeSafety).toBe(false);
  });
});
