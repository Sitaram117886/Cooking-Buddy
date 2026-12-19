import { describe, expect, it } from 'vitest';
import {
  getAllIllustrationAssets,
  getAvailableIllustrationCount,
  getRecipeIllustrationMap,
  ILLUSTRATION_ASSET_COUNT,
  MAPPED_RECIPE_COUNT,
  resolveIllustrationByAssetId,
  resolveRecipeIllustration,
} from './recipeIllustrations';

describe('recipeIllustrations central resolver & catalogue mapping integrity', () => {
  it('registers exactly 100 unique stable illustration assets (food-001..food-100)', () => {
    const assets = getAllIllustrationAssets();
    expect(ILLUSTRATION_ASSET_COUNT).toBe(100);
    expect(assets).toHaveLength(100);

    const ids = assets.map((a) => a.assetId);
    expect(new Set(ids).size).toBe(100);
    for (let i = 1; i <= 100; i += 1) {
      expect(ids[i - 1]).toBe(`food-${String(i).padStart(3, '0')}`);
    }
  });

  it('maps exactly 2,594 unique recipes to valid registered assets with zero external URLs', () => {
    const mapping = getRecipeIllustrationMap();
    const mappedIds = Object.keys(mapping);
    expect(MAPPED_RECIPE_COUNT).toBe(2594);
    expect(mappedIds).toHaveLength(2594);
    expect(new Set(mappedIds).size).toBe(2594);

    const validAssets = new Set(getAllIllustrationAssets().map((a) => a.assetId));
    for (const recipeId of mappedIds) {
      expect(recipeId).toMatch(/^cb-in-\d{5}$/);
      const assetId = mapping[recipeId];
      expect(assetId).toBeDefined();
      expect(validAssets.has(assetId!)).toBe(true);
    }
  });

  it('preserves all five accepted Low-confidence exceptions deterministically', () => {
    const acceptedExceptions: Array<[string, string]> = [
      ['cb-in-00715', 'food-044'],
      ['cb-in-03215', 'food-044'],
      ['cb-in-02907', 'food-091'],
      ['cb-in-08522', 'food-094'],
      ['cb-in-01961', 'food-066'],
    ];

    for (const [recipeId, expectedAssetId] of acceptedExceptions) {
      const resolved = resolveRecipeIllustration(recipeId);
      expect(resolved?.assetId).toBe(expectedAssetId);
    }
  });

  it('resolves every available asset strictly to local responsive WebP paths', () => {
    const assets = getAllIllustrationAssets();
    const availableAssets = assets.filter((a) => a.available);
    expect(availableAssets.length).toBe(getAvailableIllustrationCount());
    expect(availableAssets.length).toBeGreaterThanOrEqual(9);

    for (const asset of availableAssets) {
      const resolved = resolveIllustrationByAssetId(asset.assetId);
      expect(resolved).not.toBeNull();
      expect(resolved!.src384).not.toMatch(/^https?:\/\//i);
      expect(resolved!.src768).not.toMatch(/^https?:\/\//i);
      expect(resolved!.src384).toContain(`/assets/illustrations/384/${asset.assetId}.webp`);
      expect(resolved!.src768).toContain(`/assets/illustrations/768/${asset.assetId}.webp`);
      expect(resolved!.srcSet).toContain('384w');
      expect(resolved!.srcSet).toContain('768w');
      expect(asset.bytes?.w384).toBeGreaterThan(1000);
      expect(asset.bytes?.w768).toBeGreaterThan(2000);
    }
  });

  it('resolves the same recipe consistently across repeated calls and returns null for unknown IDs', () => {
    const first = resolveRecipeIllustration('cb-in-00396');
    const second = resolveRecipeIllustration('cb-in-00396');
    expect(first).toEqual(second);
    expect(first?.assetId).toBe('food-001');
    expect(first?.available).toBe(true);

    expect(resolveRecipeIllustration(null)).toBeNull();
    expect(resolveRecipeIllustration(undefined)).toBeNull();
    expect(resolveRecipeIllustration('cb-in-does-not-exist')).toBeNull();
    expect(resolveIllustrationByAssetId('food-999')).toBeNull();
  });
});
