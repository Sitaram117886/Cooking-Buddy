type SameTabListener = () => void;

const listeners = new Set<SameTabListener>();

/**
 * Lightweight same-tab refresh bus complementing cross-tab BroadcastChannel notifications.
 * Ensures Undo actions triggered after route transitions (e.g., deleting a collection from
 * Collection Detail, navigating back to My Cookbook, then clicking Undo) refresh active views
 * immediately in the same browser tab.
 */
export function notifySameTabCookbookChange(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Listener errors must never break a committed IndexedDB mutation or Undo.
    }
  }
}

export function subscribeSameTabCookbookChange(listener: SameTabListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
