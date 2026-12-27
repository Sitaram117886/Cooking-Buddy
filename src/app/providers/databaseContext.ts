import { createContext, useContext } from 'react';
import {
  db,
  dbChangeNotifier,
  type AllergyPreferenceRecord,
  type CookingBuddyDatabase,
  type CrossTabChangeNotifier,
  type FavouriteRecord,
  type PreferencesRecord,
} from '@/database';

export interface DatabaseContextValue {
  readonly database: CookingBuddyDatabase;
  readonly notifier: CrossTabChangeNotifier;
  readonly isReady: boolean;
  readonly dbError: Error | null;
  readonly favouritesByRecipeId: ReadonlyMap<string, FavouriteRecord>;
  readonly pendingFavouriteIds: ReadonlySet<string>;
  readonly preferences: PreferencesRecord | null;
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly toggleFavourite: (recipeId: string, recipeName?: string) => Promise<void>;
  readonly refreshDiscoveryState: () => Promise<void>;
}

export const DatabaseContext = createContext<DatabaseContextValue | null>(null);

const DEFAULT_FALLBACK_CONTEXT: DatabaseContextValue = {
  database: db,
  notifier: dbChangeNotifier,
  isReady: true,
  dbError: null,
  favouritesByRecipeId: new Map(),
  pendingFavouriteIds: new Set(),
  preferences: null,
  allergies: [],
  toggleFavourite: async () => {},
  refreshDiscoveryState: async () => {},
};

export function useDatabaseContext(): DatabaseContextValue {
  return useContext(DatabaseContext) ?? DEFAULT_FALLBACK_CONTEXT;
}
