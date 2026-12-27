/**
 * Per-history-entry (`location.key`) snapshot store for Search Results chunk & scroll restoration.
 *
 * Uses `sessionStorage` (`cb_search_scroll_state_v1`, bounded LRU of 20 history entries) with an
 * in-memory Map fallback for restricted-storage environments. Lives in `src/utils/` so both
 * `SearchPage` and `src/database/recentlyDeleted.ts` (`resetAllData`) can access it cleanly.
 */

export const SEARCH_SCROLL_STATE_KEY = 'cb_search_scroll_state_v1';
const MAX_SEARCH_SCROLL_SNAPSHOTS = 20;

export interface SearchScrollSnapshot {
  readonly filterKey: string;
  readonly visibleCount: number;
  readonly scrollY: number;
  readonly savedAt: number;
}

const memoryStore = new Map<string, SearchScrollSnapshot>();

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function normalizeSnapshot(raw: unknown): SearchScrollSnapshot | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const filterKey = typeof obj.filterKey === 'string' ? obj.filterKey : null;
  const visibleCount =
    typeof obj.visibleCount === 'number' &&
    Number.isFinite(obj.visibleCount) &&
    obj.visibleCount >= 1
      ? Math.floor(obj.visibleCount)
      : null;
  const scrollY =
    typeof obj.scrollY === 'number' && Number.isFinite(obj.scrollY) && obj.scrollY >= 0
      ? Math.round(obj.scrollY)
      : null;
  const savedAt =
    typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now();

  if (filterKey === null || visibleCount === null || scrollY === null) {
    return null;
  }

  return { filterKey, visibleCount, scrollY, savedAt };
}

function readAllFromSessionStorage(): Map<string, SearchScrollSnapshot> | null {
  const storage = getSafeSessionStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(SEARCH_SCROLL_STATE_KEY);
    if (!raw) {
      return new Map();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return new Map();
    }
    const entries = Object.entries(parsed as Record<string, unknown>);
    const map = new Map<string, SearchScrollSnapshot>();
    for (const [key, value] of entries) {
      const normalized = normalizeSnapshot(value);
      if (key && normalized) {
        map.set(key, normalized);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function trimLruMap(map: Map<string, SearchScrollSnapshot>): void {
  while (map.size > MAX_SEARCH_SCROLL_SNAPSHOTS) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    map.delete(oldestKey);
  }
}

function writeAllToSessionStorage(map: Map<string, SearchScrollSnapshot>): void {
  const storage = getSafeSessionStorage();
  if (!storage) {
    return;
  }
  try {
    const serialized: Record<string, SearchScrollSnapshot> = {};
    for (const [key, value] of map.entries()) {
      serialized[key] = value;
    }
    storage.setItem(SEARCH_SCROLL_STATE_KEY, JSON.stringify(serialized));
  } catch {
    // Ignore quota or private-mode restrictions; in-memory store still holds the snapshot.
  }
}

/**
 * Returns the stored Search chunk & scroll snapshot for a React Router `location.key`
 * only when its `filterKey` matches the active URL query parameters.
 */
export function getSearchScrollSnapshot(
  locationKey: string,
  expectedFilterKey: string,
): SearchScrollSnapshot | null {
  if (!locationKey) {
    return null;
  }

  const fromMemory = memoryStore.get(locationKey);
  if (fromMemory) {
    return fromMemory.filterKey === expectedFilterKey ? fromMemory : null;
  }

  const fromSession = readAllFromSessionStorage();
  if (!fromSession) {
    return null;
  }
  const found = fromSession.get(locationKey);
  if (!found) {
    return null;
  }
  memoryStore.set(locationKey, found);
  trimLruMap(memoryStore);
  return found.filterKey === expectedFilterKey ? found : null;
}

/**
 * Saves or updates the Search chunk & scroll snapshot for a React Router `location.key`.
 */
export function saveSearchScrollSnapshot(
  locationKey: string,
  input: {
    readonly filterKey: string;
    readonly visibleCount: number;
    readonly scrollY: number;
  },
): void {
  if (!locationKey) {
    return;
  }
  const visibleCount = Math.max(1, Math.floor(input.visibleCount));
  const scrollY = Math.max(0, Math.round(Number.isFinite(input.scrollY) ? input.scrollY : 0));

  const entry: SearchScrollSnapshot = {
    filterKey: input.filterKey,
    visibleCount,
    scrollY,
    savedAt: Date.now(),
  };

  // Refresh LRU recency in memory
  memoryStore.delete(locationKey);
  memoryStore.set(locationKey, entry);
  trimLruMap(memoryStore);

  // Sync with sessionStorage
  const merged = readAllFromSessionStorage() ?? new Map<string, SearchScrollSnapshot>();
  merged.delete(locationKey);
  merged.set(locationKey, entry);
  trimLruMap(merged);
  writeAllToSessionStorage(merged);
}

/**
 * Clears all Search scroll & chunk restoration snapshots (called during Settings -> Reset All Data
 * and in test cleanup).
 */
export function clearSearchScrollSnapshots(): void {
  memoryStore.clear();
  const storage = getSafeSessionStorage();
  if (storage) {
    try {
      storage.removeItem(SEARCH_SCROLL_STATE_KEY);
    } catch {
      // Ignore restricted storage contexts
    }
  }
}
