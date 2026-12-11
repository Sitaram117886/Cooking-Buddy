import { useCallback } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';

export interface UseFavouritesResult {
  readonly isReady: boolean;
  readonly isFavourite: (recipeId: string) => boolean;
  readonly isPending: (recipeId: string) => boolean;
  readonly toggleFavourite: (recipeId: string, recipeName?: string) => Promise<void>;
}

/**
 * Shared favourite toggle hook wired to Stage 2's IndexedDB `favouritesRepository`,
 * Undo restoration, and cross-tab `dbChangeNotifier` via `DatabaseProvider` (S4-D6).
 */
export function useFavourites(): UseFavouritesResult {
  const { isReady, favouritesByRecipeId, pendingFavouriteIds, toggleFavourite } =
    useDatabaseContext();

  const isFavourite = useCallback(
    (recipeId: string) => favouritesByRecipeId.has(recipeId),
    [favouritesByRecipeId],
  );

  const isPending = useCallback(
    (recipeId: string) => pendingFavouriteIds.has(recipeId),
    [pendingFavouriteIds],
  );

  return {
    isReady,
    isFavourite,
    isPending,
    toggleFavourite,
  };
}
