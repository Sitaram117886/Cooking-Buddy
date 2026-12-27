import { describe, expect, it } from 'vitest';
import {
  buildSearchUrl,
  parseSearchFiltersFromParams,
  serializeSearchFiltersToParams,
} from './urlState';

describe('Stage 4 Search URL state serialization & sanitization', () => {
  it('round-trips all approved query parameters cleanly', () => {
    const params = serializeSearchFiltersToParams({
      query: 'paneer',
      cuisineGroups: ['Indian', 'Continental'],
      cuisines: ['North Indian Recipes'],
      timeBuckets: ['under_15', '15_to_30'],
      difficulties: ['Easy'],
      courses: ['Lunch', 'Dinner'],
      collectionId: '30-minute-meals',
      sort: 'quickest',
    });

    expect(params.get('q')).toBe('paneer');
    expect(params.getAll('cuisineGroup')).toEqual(['Indian', 'Continental']);
    expect(params.getAll('cuisine')).toEqual(['North Indian Recipes']);
    expect(params.getAll('time')).toEqual(['under_15', '15_to_30']);
    expect(params.getAll('difficulty')).toEqual(['Easy']);
    expect(params.getAll('course')).toEqual(['Lunch', 'Dinner']);
    expect(params.get('collection')).toBe('30-minute-meals');
    expect(params.get('sort')).toBe('quickest');

    const parsed = parseSearchFiltersFromParams(params);
    expect(parsed).toEqual({
      query: 'paneer',
      cuisineGroups: ['Indian', 'Continental'],
      cuisines: ['North Indian Recipes'],
      timeBuckets: ['under_15', '15_to_30'],
      difficulties: ['Easy'],
      courses: ['Lunch', 'Dinner'],
      collectionId: '30-minute-meals',
      sort: 'quickest',
    });
  });

  it('sanitizes unapproved sort values (D06) and diet-like Course params (D07)', () => {
    const params = new URLSearchParams(
      'q=dal&sort=popular&course=Vegetarian&course=Vegan&course=Lunch&cuisineGroup=Invalid&collection=fake',
    );
    const parsed = parseSearchFiltersFromParams(params);

    expect(parsed.sort).toBe('relevance');
    expect(parsed.courses).toEqual(['Lunch']);
    expect(parsed.cuisineGroups).toEqual([]);
    expect(parsed.collectionId).toBeNull();
  });

  it('builds clean shareable /search URLs', () => {
    expect(buildSearchUrl({ cuisineGroups: ['Indian'] })).toBe('/search?cuisineGroup=Indian');
    expect(buildSearchUrl({ collectionId: 'desserts' })).toBe('/search?collection=desserts');
    expect(buildSearchUrl({})).toBe('/search');
  });
});
