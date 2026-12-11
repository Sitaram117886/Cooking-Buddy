import { describe, expect, it } from 'vitest';
import type { AllergyPreferenceRecord } from '@/database';
import { evaluateCardAllergy } from './evaluateCardAllergy';

const allergenNames = new Map<string, string>([
  ['alg-dairy', 'Milk & Dairy'],
  ['alg-peanuts', 'Peanuts'],
  ['alg-gluten', 'Gluten'],
]);

function makeAllergy(allergenId: string, deletedAt: string | null = null): AllergyPreferenceRecord {
  return {
    allergyId: `algpref-${allergenId}`,
    allergenId,
    severity: 'severe',
    notes: null,
    createdAt: '2026-12-11T00:00:00.000Z',
    updatedAt: '2026-12-11T00:00:00.000Z',
    deletedAt,
    revision: 1,
  };
}

describe('evaluateCardAllergy (Blueprint §6.3, §14.3)', () => {
  it('returns none with canGuaranteeSafety: false when user has no active allergies', () => {
    const res = evaluateCardAllergy(
      {
        verifiedAllergenIds: ['alg-dairy'],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
      },
      [],
      allergenNames,
    );
    expect(res).toEqual({
      status: 'none',
      matchedConflictIds: [],
      matchedIncompleteIds: [],
      label: undefined,
      canGuaranteeSafety: false,
    });
  });

  it('prioritizes confirmed conflict over incomplete when both match user allergies', () => {
    const res = evaluateCardAllergy(
      {
        verifiedAllergenIds: ['alg-dairy'],
        needsReviewAllergenIds: ['alg-gluten'],
        hasUnresolvedOrAmbiguousIngredients: false,
      },
      [makeAllergy('alg-dairy'), makeAllergy('alg-gluten')],
      allergenNames,
    );
    expect(res.status).toBe('conflict');
    expect(res.matchedConflictIds).toEqual(['alg-dairy']);
    expect(res.matchedIncompleteIds).toEqual(['alg-gluten']);
    expect(res.label).toBe('Contains Milk & Dairy');
    expect(res.canGuaranteeSafety).toBe(false);
  });

  it('returns incomplete when a user allergen matches needsReviewAllergenIds or recipe has unresolved ingredients', () => {
    const needsReviewRes = evaluateCardAllergy(
      {
        verifiedAllergenIds: [],
        needsReviewAllergenIds: ['alg-peanuts'],
        hasUnresolvedOrAmbiguousIngredients: false,
      },
      [makeAllergy('alg-peanuts')],
      allergenNames,
    );
    expect(needsReviewRes.status).toBe('incomplete');
    expect(needsReviewRes.label).toBe('Check Peanuts (unverified)');
    expect(needsReviewRes.canGuaranteeSafety).toBe(false);

    const unresolvedRes = evaluateCardAllergy(
      {
        verifiedAllergenIds: [],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: true,
      },
      [makeAllergy('alg-peanuts')],
      allergenNames,
    );
    expect(unresolvedRes.status).toBe('incomplete');
    expect(unresolvedRes.label).toBe('Allergy info incomplete');
    expect(unresolvedRes.canGuaranteeSafety).toBe(false);
  });

  it('ignores soft-deleted allergy records and never labels a recipe allergy-safe', () => {
    const res = evaluateCardAllergy(
      {
        verifiedAllergenIds: ['alg-dairy'],
        needsReviewAllergenIds: [],
        hasUnresolvedOrAmbiguousIngredients: false,
      },
      [makeAllergy('alg-dairy', '2026-12-11T01:00:00.000Z')],
      allergenNames,
    );
    expect(res.status).toBe('none');
    expect(res.label).toBeUndefined();
    expect(res.canGuaranteeSafety).toBe(false);
  });
});
