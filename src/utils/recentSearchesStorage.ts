/**
 * Shared localStorage persistence helper for Cooking Buddy Recent Searches.
 *
 * Lives in `src/utils/` (shared infrastructure layer) so both the database Reset All Data
 * routine (`src/database/recentlyDeleted.ts`) and Search/Explore UI components can share
 * the same key without introducing upward dependencies from database to feature modules.
 *
 * Rules:
 * - Stores up to 4 recently selected recipes (uniquely deduplicated by `recipeId`, newest first).
 * - Only populated when a user explicitly selects a recipe from active search results.
 * - Cleared during Settings -> Reset All Data alongside `cb_welcome_info_seen_v1`.
 */

export const RECENT_SEARCHES_STORAGE_KEY = 'cb_recent_searches_v1';
export const MAX_RECENT_SEARCHES = 4;
const RECENT_SEARCHES_UPDATED_EVENT = 'cb:recent-searches-updated';

export interface RecentSearchEntry {
  readonly recipeId: string;
  readonly name: string;
  readonly cuisineDisplay: string;
  readonly totalTimeMins: number | null;
  readonly selectedAt: string;
}

export interface RecordRecentSearchInput {
  readonly recipeId: string;
  readonly name: string;
  readonly cuisineDisplay: string;
  readonly totalTimeMins: number | null;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function notifyRecentSearchesUpdated(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.dispatchEvent(new CustomEvent(RECENT_SEARCHES_UPDATED_EVENT));
  } catch {
    // Ignore restricted event environments
  }
}

function normalizeEntry(raw: unknown): RecentSearchEntry | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const recipeId = typeof obj.recipeId === 'string' ? obj.recipeId.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!recipeId || !name) {
    return null;
  }
  const cuisineDisplay = typeof obj.cuisineDisplay === 'string' ? obj.cuisineDisplay.trim() : '';
  const totalTimeMins =
    typeof obj.totalTimeMins === 'number' && Number.isFinite(obj.totalTimeMins)
      ? obj.totalTimeMins
      : null;
  const selectedAt =
    typeof obj.selectedAt === 'string' && obj.selectedAt.trim().length > 0
      ? obj.selectedAt
      : new Date(0).toISOString();

  return {
    recipeId,
    name,
    cuisineDisplay,
    totalTimeMins,
    selectedAt,
  };
}

/**
 * Reads up to `MAX_RECENT_SEARCHES` validated, deduplicated recent search entries (newest first).
 * Returns an empty array if storage is empty, unavailable, or contains invalid JSON.
 */
export function getRecentSearches(): RecentSearchEntry[] {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<string>();
    const results: RecentSearchEntry[] = [];
    for (const item of parsed) {
      const normalized = normalizeEntry(item);
      if (!normalized || seen.has(normalized.recipeId)) {
        continue;
      }
      seen.add(normalized.recipeId);
      results.push(normalized);
      if (results.length >= MAX_RECENT_SEARCHES) {
        break;
      }
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Records a selected recipe in Recent Searches:
 * - Deduplicates by `recipeId` (moving an existing entry to the top).
 * - Caps the stored list to the latest 4 entries.
 * - Notifies same-tab subscribers immediately.
 */
export function recordRecentSearch(input: RecordRecentSearchInput): RecentSearchEntry[] {
  const recipeId = input.recipeId.trim();
  const name = input.name.trim();
  if (!recipeId || !name) {
    return getRecentSearches();
  }

  const nextEntry: RecentSearchEntry = {
    recipeId,
    name,
    cuisineDisplay: input.cuisineDisplay.trim(),
    totalTimeMins:
      typeof input.totalTimeMins === 'number' && Number.isFinite(input.totalTimeMins)
        ? input.totalTimeMins
        : null,
    selectedAt: new Date().toISOString(),
  };

  const existing = getRecentSearches().filter((entry) => entry.recipeId !== recipeId);
  const nextList = [nextEntry, ...existing].slice(0, MAX_RECENT_SEARCHES);

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore quota or private-mode restrictions
    }
  }

  notifyRecentSearchesUpdated();
  return nextList;
}

/**
 * Clears all stored Recent Searches (called during Settings -> Reset All Data).
 */
export function clearRecentSearches(): void {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
    } catch {
      // Ignore restricted storage contexts
    }
  }
  notifyRecentSearchesUpdated();
}

/**
 * Subscribes to same-tab and cross-tab updates to Recent Searches.
 */
export function subscribeRecentSearches(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleSameTab = () => {
    listener();
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === RECENT_SEARCHES_STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener(RECENT_SEARCHES_UPDATED_EVENT, handleSameTab);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(RECENT_SEARCHES_UPDATED_EVENT, handleSameTab);
    window.removeEventListener('storage', handleStorage);
  };
}
