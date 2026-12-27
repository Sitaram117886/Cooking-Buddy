import { describe, expect, it } from 'vitest';
import allergensData from '../../../recipe-data/allergens/allergens.json';
import dictionaryData from '../../../recipe-data/ingredients/dictionary.json';
import normalizationData from '../../../recipe-data/ingredients/normalization_mappings.json';
import manifestData from '../../../recipe-data/manifest.json';
import coursesData from '../../../recipe-data/metadata/courses.json';
import cuisinesData from '../../../recipe-data/metadata/cuisines.json';
import searchIndexData from '../../../recipe-data/search-index.json';
import type { CatalogueDiscoveryBundle } from '@/types/catalogue';
import {
  APPROVED_SORT_OPTIONS,
  EMPTY_DISCOVERY_FILTERS,
  createDiscoverySearchEngine,
  damerauLevenshteinBounded,
  maxFuzzyDistance,
} from './index';

const bundle: CatalogueDiscoveryBundle = {
  manifest: manifestData as unknown as CatalogueDiscoveryBundle['manifest'],
  searchIndex: searchIndexData as unknown as CatalogueDiscoveryBundle['searchIndex'],
  dictionary: dictionaryData as unknown as CatalogueDiscoveryBundle['dictionary'],
  normalization: normalizationData as unknown as CatalogueDiscoveryBundle['normalization'],
  cuisines: cuisinesData as unknown as CatalogueDiscoveryBundle['cuisines'],
  courses: coursesData as unknown as CatalogueDiscoveryBundle['courses'],
  allergens: allergensData as unknown as CatalogueDiscoveryBundle['allergens'],
};
const engine = createDiscoverySearchEngine(bundle);

describe('Stage 4 Discovery Search Engine (Real 2,594-recipe catalogue)', () => {
  it('enforces approved Damerau-Levenshtein fuzzy thresholds', () => {
    expect(maxFuzzyDistance(3)).toBe(0);
    expect(maxFuzzyDistance(4)).toBe(1);
    expect(maxFuzzyDistance(6)).toBe(1);
    expect(maxFuzzyDistance(7)).toBe(2);
    expect(damerauLevenshteinBounded('paner', 'paneer', 1)).toBe(1);
    expect(damerauLevenshteinBounded('biriyani', 'biryani', 2)).toBe(1);
    expect(damerauLevenshteinBounded('paener', 'paneer', 1)).toBe(1); // transposition
  });

  it('searches recipe names, Hindi/English/regional aliases, cuisines, and fuzzy spelling accurately', () => {
    // Hindi alias "aloo" resolves to Potato recipes even when title uses Potato/Aloo
    const aloo = engine.search({ ...EMPTY_DISCOVERY_FILTERS, query: 'aloo' });
    expect(aloo.totalCount).toBeGreaterThan(50);
    expect(aloo.recipes.some((r) => r.ingredientIds.includes('ing-potato'))).toBe(true);

    // Hindi alias "dahi" resolves to Curd/Yogurt
    const dahiSuggestions = engine.getSuggestions('dahi');
    expect(dahiSuggestions.ingredients.some((i) => i.ingredientId === 'ing-curd')).toBe(true);

    // Fuzzy typo "paner" finds Paneer recipes
    const fuzzyPaneer = engine.search({ ...EMPTY_DISCOVERY_FILTERS, query: 'paner' });
    expect(fuzzyPaneer.totalCount).toBeGreaterThan(20);
    expect(fuzzyPaneer.recipes.some((r) => r.name.toLowerCase().includes('paneer'))).toBe(true);

    // Cuisine search
    const gujarati = engine.search({ ...EMPTY_DISCOVERY_FILTERS, query: 'Gujarati' });
    expect(gujarati.totalCount).toBeGreaterThanOrEqual(60);
  });

  it('preserves distinct ingredient identities and never merges distinctFrom pairs', () => {
    const leavesSug = engine.getSuggestions('coriander leaves');
    expect(leavesSug.ingredients.map((i) => i.ingredientId)).toContain('ing-coriander-leaves');
    expect(leavesSug.ingredients.map((i) => i.ingredientId)).not.toContain('ing-coriander-seeds');

    const seedsSug = engine.getSuggestions('coriander seeds');
    expect(seedsSug.ingredients.map((i) => i.ingredientId)).toContain('ing-coriander-seeds');
    expect(seedsSug.ingredients.map((i) => i.ingredientId)).not.toContain('ing-coriander-leaves');

    const greenChilliSug = engine.getSuggestions('green chilli');
    expect(greenChilliSug.ingredients.map((i) => i.ingredientId)).toContain('ing-green-chilli');
    expect(greenChilliSug.ingredients.map((i) => i.ingredientId)).not.toContain(
      'ing-red-chilli-powder',
    );
  });

  it('caps grouped live suggestions at 5 recipes, 4 ingredients, and 3 cuisines', () => {
    const suggestions = engine.getSuggestions('indian');
    expect(suggestions.recipes.length).toBeLessThanOrEqual(5);
    expect(suggestions.recipes.length).toBeGreaterThan(0);
    expect(suggestions.ingredients.length).toBeLessThanOrEqual(4);
    expect(suggestions.cuisines.length).toBeLessThanOrEqual(3);
    expect(suggestions.cuisines.length).toBeGreaterThan(0);
  });

  it('enforces OR within filter category, AND across categories, and excludes all 6 diet-like Course labels (D07)', () => {
    // Course filter facets must have exactly 13 culinary courses and zero diet-like labels
    const courseValues = engine.facets.courses.map((c) => c.value);
    expect(courseValues).toHaveLength(13);
    for (const forbidden of [
      'Vegetarian',
      'Eggetarian',
      'No Onion No Garlic (Sattvic)',
      'High Protein Vegetarian',
      'Vegan',
      'Sugar Free Diet',
      'Non Vegeterian',
    ]) {
      expect(courseValues).not.toContain(forbidden);
    }

    // All 15 diet-like Course recipes remain searchable & present in unfiltered catalogue
    const allResults = engine.search(EMPTY_DISCOVERY_FILTERS);
    expect(allResults.totalCount).toBe(2594);
    expect(allResults.recipes.filter((r) => r.isDietLikeCourse)).toHaveLength(15);

    // OR within category: Continental (413) OR Other (164) = 577
    const orGroups = engine.search({
      ...EMPTY_DISCOVERY_FILTERS,
      cuisineGroups: ['Continental', 'Other'],
    });
    expect(orGroups.totalCount).toBe(413 + 164);

    // AND across categories: Continental AND Dessert = 89
    const andResult = engine.search({
      ...EMPTY_DISCOVERY_FILTERS,
      cuisineGroups: ['Continental'],
      courses: ['Dessert'],
    });
    expect(andResult.totalCount).toBe(89);
    expect(
      andResult.recipes.every(
        (r) => r.cuisineGroup === 'Continental' && r.courseDisplay === 'Dessert',
      ),
    ).toBe(true);
  });

  it('supports only the three approved sort options (Most Relevant, Quickest to Cook, A-Z)', () => {
    expect(APPROVED_SORT_OPTIONS.map((o) => o.value)).toEqual(['relevance', 'quickest', 'az']);

    const quickest = engine.search({ ...EMPTY_DISCOVERY_FILTERS, sort: 'quickest' });
    for (let i = 1; i < quickest.recipes.length; i++) {
      expect(quickest.recipes[i]!.totalTimeMins).toBeGreaterThanOrEqual(
        quickest.recipes[i - 1]!.totalTimeMins,
      );
    }

    const az = engine.search({ ...EMPTY_DISCOVERY_FILTERS, sort: 'az' });
    for (let i = 1; i < az.recipes.length; i++) {
      expect(az.recipes[i - 1]!.name.localeCompare(az.recipes[i]!.name)).toBeLessThanOrEqual(0);
    }
  });

  it('provides real catalogue-backed recovery suggestions when no recipes match (never fabricated)', () => {
    const empty = engine.search({
      ...EMPTY_DISCOVERY_FILTERS,
      query: 'paneer',
      cuisineGroups: ['Other'],
      timeBuckets: ['under_15'],
      courses: ['Dessert'],
    });
    expect(empty.totalCount).toBe(0);
    expect(empty.recoverySuggestions.length).toBeGreaterThan(0);
    for (const suggestion of empty.recoverySuggestions) {
      expect(suggestion.resultCount).toBeGreaterThan(0);
      expect(engine.search(suggestion.nextFilters).totalCount).toBe(suggestion.resultCount);
    }
  });

  it('meets the <300ms local search performance target across all 2,594 recipes', () => {
    const queries = ['paneer', 'aloo', 'south indian', 'biriyani', 'coriander leaves'];
    const start = performance.now();
    for (const q of queries) {
      engine.search({
        ...EMPTY_DISCOVERY_FILTERS,
        query: q,
        cuisineGroups: ['Indian'],
        sort: 'relevance',
      });
      engine.getSuggestions(q);
    }
    const elapsedPerQuery = (performance.now() - start) / queries.length;
    expect(elapsedPerQuery).toBeLessThan(300);
  });
});
