import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSearchScrollSnapshots,
  getSearchScrollSnapshot,
  saveSearchScrollSnapshot,
  SEARCH_SCROLL_STATE_KEY,
} from './searchScrollStorage';

describe('searchScrollStorage', () => {
  beforeEach(() => {
    clearSearchScrollSnapshots();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearSearchScrollSnapshots();
  });

  it('persists and retrieves snapshots per locationKey only when filterKey matches', () => {
    saveSearchScrollSnapshot('hist-key-1', {
      filterKey: 'q=paneer',
      visibleCount: 72,
      scrollY: 1840,
    });

    expect(getSearchScrollSnapshot('hist-key-1', 'q=paneer')).toEqual(
      expect.objectContaining({
        filterKey: 'q=paneer',
        visibleCount: 72,
        scrollY: 1840,
      }),
    );

    // Mismatched filterKey must never restore an unrelated search
    expect(getSearchScrollSnapshot('hist-key-1', 'q=biryani')).toBeNull();
    expect(getSearchScrollSnapshot('unknown-key', 'q=paneer')).toBeNull();
  });

  it('evicts oldest entries beyond the 20-entry LRU cap and clears cleanly', () => {
    for (let i = 1; i <= 25; i += 1) {
      saveSearchScrollSnapshot(`k-${i}`, {
        filterKey: `q=dish${i}`,
        visibleCount: 48,
        scrollY: i * 100,
      });
    }

    expect(getSearchScrollSnapshot('k-1', 'q=dish1')).toBeNull();
    expect(getSearchScrollSnapshot('k-5', 'q=dish5')).toBeNull();
    expect(getSearchScrollSnapshot('k-6', 'q=dish6')?.visibleCount).toBe(48);
    expect(getSearchScrollSnapshot('k-25', 'q=dish25')?.scrollY).toBe(2500);

    clearSearchScrollSnapshots();
    expect(window.sessionStorage.getItem(SEARCH_SCROLL_STATE_KEY)).toBeNull();
    expect(getSearchScrollSnapshot('k-25', 'q=dish25')).toBeNull();
  });

  it('falls back to in-memory storage cleanly if sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() =>
      saveSearchScrollSnapshot('mem-key', {
        filterKey: 'q=dal',
        visibleCount: 48,
        scrollY: 920,
      }),
    ).not.toThrow();

    expect(getSearchScrollSnapshot('mem-key', 'q=dal')).toEqual(
      expect.objectContaining({ visibleCount: 48, scrollY: 920 }),
    );
  });
});
