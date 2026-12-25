/**
 * Shared localStorage persistence helper for the Homepage Welcome & Information Panel.
 *
 * Lives in `src/utils/` (shared infrastructure layer) so both the database Reset All Data
 * routine (`src/database/recentlyDeleted.ts`) and UI components (`src/components/homepage-info/`)
 * can interact with the same key without introducing upward dependencies from database to UI.
 */

export const WELCOME_INFO_SEEN_KEY = 'cb_welcome_info_seen_v1';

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

/**
 * Returns `true` when the visitor has already seen the first-visit Homepage Welcome Panel.
 * Defaults to `false` if storage is empty or unavailable.
 */
export function hasSeenWelcomeInfo(): boolean {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return false;
  }
  try {
    return storage.getItem(WELCOME_INFO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Persists that the visitor has seen the first-visit Homepage Welcome Panel so it does not
 * automatically reopen on refreshes or future visits.
 */
export function markWelcomeInfoSeen(): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(WELCOME_INFO_SEEN_KEY, '1');
  } catch {
    // Ignore quota or private-mode restrictions
  }
}

/**
 * Clears the welcome-seen flag (called during Settings -> Reset All Data) so the first-visit
 * welcome parchment is eligible to appear again after a full factory reset.
 */
export function clearWelcomeInfoSeen(): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(WELCOME_INFO_SEEN_KEY);
  } catch {
    // Ignore restricted storage contexts
  }
}
