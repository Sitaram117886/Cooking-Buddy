import { describe, expect, it } from 'vitest';
import { TEXT_LIMITS, type CollectionRecipeRecord } from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import { deriveAutoCollageSlots, validateCustomCoverBlob } from './collectionCover';

function makeMembership(
  id: string,
  recipeId: string,
  addedAt: string,
  deletedAt: string | null = null,
): CollectionRecipeRecord {
  return {
    id,
    collectionId: 'col_1',
    recipeId,
    addedAt,
    deletedAt,
    revision: 1,
  };
}

function makeSummary(
  recipeId: string,
  name: string,
  placeholderKey = 'placeholder-indian',
): CatalogueRecipeSummary {
  return {
    recipeId,
    chunkId: 'recipes-001',
    name,
    cuisineGroup: 'Indian',
    cuisineDisplay: 'North Indian Recipes',
    courseDisplay: 'Lunch',
    isDietLikeCourse: false,
    totalTimeMins: 30,
    difficulty: 'Easy',
    quickEasyBucket: '15_to_30',
    placeholderKey,
    ingredientIds: ['ing-paneer'],
    verifiedAllergenIds: [],
    needsReviewAllergenIds: [],
    hasUnresolvedOrAmbiguousIngredients: false,
  };
}

describe('collectionCover service (S8-D2)', () => {
  const recipeMap = new Map<string, CatalogueRecipeSummary>([
    ['cb-in-00001', makeSummary('cb-in-00001', 'Masala Karela', 'placeholder-indian')],
    ['cb-in-00002', makeSummary('cb-in-00002', 'Pasta Primavera', 'placeholder-continental')],
    ['cb-in-00003', makeSummary('cb-in-00003', 'Thai Curry', 'placeholder-other')],
    ['cb-in-00004', makeSummary('cb-in-00004', 'Dal Tadka', 'placeholder-indian')],
    ['cb-in-00005', makeSummary('cb-in-00005', 'Jeera Rice', 'placeholder-indian')],
  ]);

  it('handles 0, 1, 2, 3, and 4+ active memberships deterministically by addedAt ascending', () => {
    expect(deriveAutoCollageSlots([], recipeMap)).toEqual([]);

    const one = deriveAutoCollageSlots(
      [makeMembership('m1', 'cb-in-00001', '2026-12-12T10:00:00.000Z')],
      recipeMap,
    );
    expect(one).toHaveLength(1);
    expect(one[0]?.monogram).toBe('MK');

    const fiveUnsorted = [
      makeMembership('m5', 'cb-in-00005', '2026-12-12T10:05:00.000Z'),
      makeMembership('m2', 'cb-in-00002', '2026-12-12T10:02:00.000Z'),
      makeMembership('m4', 'cb-in-00004', '2026-12-12T10:04:00.000Z'),
      makeMembership('m1', 'cb-in-00001', '2026-12-12T10:01:00.000Z'),
      makeMembership('m3', 'cb-in-00003', '2026-12-12T10:03:00.000Z'),
      // Soft-deleted membership must be excluded even if earlier
      makeMembership('m0', 'cb-in-00005', '2026-12-12T09:00:00.000Z', '2026-12-12T09:30:00.000Z'),
    ];

    const slots = deriveAutoCollageSlots(fiveUnsorted, recipeMap);
    expect(slots).toHaveLength(4);
    expect(slots.map((s) => s.recipeId)).toEqual([
      'cb-in-00001',
      'cb-in-00002',
      'cb-in-00003',
      'cb-in-00004',
    ]);
    expect(slots[1]?.placeholderKey).toBe('placeholder-continental');
    expect(slots[2]?.placeholderKey).toBe('placeholder-other');
  });

  it('preserves unavailable recipes cleanly inside auto collage slots', () => {
    const slots = deriveAutoCollageSlots(
      [makeMembership('m1', 'cb-in-99999', '2026-12-12T10:00:00.000Z')],
      recipeMap,
    );
    expect(slots).toHaveLength(1);
    expect(slots[0]?.isUnavailable).toBe(true);
    expect(slots[0]?.monogram).toBe('?');
  });

  it('validates JPEG, PNG, and WebP Blobs up to 5 MB and rejects invalid formats, empty files, and oversize files', () => {
    const validPng = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const validJpg = new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' });
    const validWebp = new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'image/webp' });
    expect(validateCustomCoverBlob(validPng).valid).toBe(true);
    expect(validateCustomCoverBlob(validJpg).valid).toBe(true);
    expect(validateCustomCoverBlob(validWebp).valid).toBe(true);

    const invalidSvg = new Blob(['<svg></svg>'], { type: 'image/svg+xml' });
    expect(validateCustomCoverBlob(invalidSvg).valid).toBe(false);

    const emptyBlob = new Blob([], { type: 'image/png' });
    expect(validateCustomCoverBlob(emptyBlob).valid).toBe(false);

    const hugeBlob = new Blob([new Uint8Array(TEXT_LIMITS.maxCoverBlobBytes + 1)], {
      type: 'image/jpeg',
    });
    expect(validateCustomCoverBlob(hugeBlob).valid).toBe(false);
  });
});
