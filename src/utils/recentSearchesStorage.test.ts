import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRecentSearches,
  getRecentSearches,
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_STORAGE_KEY,
  recordRecentSearch,
  subscribeRecentSearches,
} from './recentSearchesStorage';

describe('recentSearchesStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('returns empty array when no recent searches are stored', () => {
    expect(getRecentSearches()).toEqual([]);
  });

  it('records recipes newest-first, deduplicates by recipeId, and caps at 4 entries', () => {
    recordRecentSearch({
      recipeId: 'cb-in-00001',
      name: 'Masala Karela',
      cuisineDisplay: 'Indian',
      totalTimeMins: 45,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00002',
      name: 'Paneer Tikka',
      cuisineDisplay: 'North Indian Recipes',
      totalTimeMins: 35,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00003',
      name: 'Idli Sambar',
      cuisineDisplay: 'South Indian Recipes',
      totalTimeMins: 40,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00004',
      name: 'Dal Tadka',
      cuisineDisplay: 'North Indian Recipes',
      totalTimeMins: 25,
    });
    recordRecentSearch({
      recipeId: 'cb-in-00005',
      name: 'Aloo Paratha',
      cuisineDisplay: 'North Indian Recipes',
      totalTimeMins: 30,
    });

    const afterFive = getRecentSearches();
    expect(afterFive).toHaveLength(MAX_RECENT_SEARCHES);
    expect(afterFive.map((item) => item.recipeId)).toEqual([
      'cb-in-00005',
      'cb-in-00004',
      'cb-in-00003',
      'cb-in-00002',
    ]);

    // Re-selecting an existing entry promotes it to top without creating a duplicate
    recordRecentSearch({
      recipeId: 'cb-in-00003',
      name: 'Idli Sambar',
      cuisineDisplay: 'South Indian Recipes',
      totalTimeMins: 40,
    });

    const afterDedup = getRecentSearches();
    expect(afterDedup).toHaveLength(4);
    expect(afterDedup.map((item) => item.recipeId)).toEqual([
      'cb-in-00003',
      'cb-in-00005',
      'cb-in-00004',
      'cb-in-00002',
    ]);
  });

  it('ignores blank recipeId/name inputs, handles corrupted JSON, and clears cleanly', () => {
    recordRecentSearch({
      recipeId: '   ',
      name: 'Invalid',
      cuisineDisplay: 'Indian',
      totalTimeMins: 10,
    });
    expect(getRecentSearches()).toEqual([]);

    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, '{not-valid-json');
    expect(getRecentSearches()).toEqual([]);

    recordRecentSearch({
      recipeId: 'cb-in-00396',
      name: 'Sweet Potato Dal',
      cuisineDisplay: 'Indian',
      totalTimeMins: 30,
    });
    expect(getRecentSearches()).toHaveLength(1);

    const listener = vi.fn();
    const unsub = subscribeRecentSearches(listener);
    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
    expect(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();
  });

  it('handles restricted localStorage without throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(() => getRecentSearches()).not.toThrow();
    expect(getRecentSearches()).toEqual([]);
    expect(() =>
      recordRecentSearch({
        recipeId: 'cb-in-00001',
        name: 'Dal',
        cuisineDisplay: 'Indian',
        totalTimeMins: 20,
      }),
    ).not.toThrow();
    expect(() => clearRecentSearches()).not.toThrow();
  });
});
