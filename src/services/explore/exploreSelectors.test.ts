import { describe, expect, it } from 'vitest';
import searchIndexData from '../../../recipe-data/search-index.json';
import type { CatalogueSearchIndex } from '@/types/catalogue';
import {
  getBrowseByCuisineSummaries,
  getFeaturedCollectionSummaries,
  getQuickAndEasyRecipes,
  getQuickEasyBucketCounts,
} from './index';

const searchIndex = searchIndexData as unknown as CatalogueSearchIndex;
const recipes = searchIndex.recipes;

describe('Stage 4 Explore Selectors & Featured Collections (Real 2,594-recipe catalogue)', () => {
  it('computes exact verified counts for all six approved Featured Collections (S4-D3)', () => {
    const summaries = getFeaturedCollectionSummaries(recipes);
    expect(summaries).toHaveLength(6);

    const countById = Object.fromEntries(summaries.map((s) => [s.id, s.recipeCount]));
    expect(countById).toEqual({
      'north-indian-classics': 373,
      'south-indian-kitchen': 706,
      '30-minute-meals': 261,
      'snacks-and-appetizers': 587,
      'continental-table': 413,
      desserts: 257,
    });

    // Verify every matched recipe satisfies its predicate and has zero intra-collection duplicates
    for (const col of summaries) {
      const matched = recipes.filter(col.matches);
      expect(matched).toHaveLength(col.recipeCount);
      expect(new Set(matched.map((r) => r.recipeId)).size).toBe(col.recipeCount);
    }
  });

  it('returns exact Explore cuisine group counts and prioritizes preferredCuisines without hiding other groups (D04)', () => {
    const defaultGroups = getBrowseByCuisineSummaries(recipes, []);
    expect(defaultGroups.map((g) => [g.group, g.recipeCount])).toEqual([
      ['Indian', 2017],
      ['Continental', 413],
      ['Other', 164],
    ]);

    const preferredContinental = getBrowseByCuisineSummaries(recipes, ['Continental']);
    expect(preferredContinental).toHaveLength(3);
    expect(preferredContinental[0]!.group).toBe('Continental');
    expect(preferredContinental[0]!.isPreferred).toBe(true);
    expect(preferredContinental.map((g) => g.group)).toContain('Indian');
    expect(preferredContinental.map((g) => g.group)).toContain('Other');
  });

  it('groups Quick & Easy recipes into Under 15, 15-30, and 30-45 minutes and respects D04 prioritization', () => {
    expect(getQuickEasyBucketCounts(recipes)).toEqual({
      under_15: 63,
      '15_to_30': 781,
      '30_to_45': 811,
    });

    const under15 = getQuickAndEasyRecipes(recipes, 'under_15', [], 6);
    expect(under15).toHaveLength(6);
    expect(under15.every((r) => r.totalTimeMins < 15)).toBe(true);

    const preferredContinentalUnder15 = getQuickAndEasyRecipes(
      recipes,
      'under_15',
      ['Continental'],
      6,
    );
    expect(preferredContinentalUnder15[0]!.cuisineGroup).toBe('Continental');
  });
});
