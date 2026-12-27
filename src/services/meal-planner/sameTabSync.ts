type SameTabListener = () => void;

const listeners = new Set<SameTabListener>();

/**
 * Lightweight same-tab refresh bus for Meal Planner & Explore Today's Meal Plan (S9-UI-2),
 * complementing cross-tab BroadcastChannel notifications.
 */
export function notifySameTabMealPlannerChange(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Listener errors must never disrupt committed IndexedDB transactions.
    }
  }
}

export function subscribeSameTabMealPlannerChange(listener: SameTabListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
