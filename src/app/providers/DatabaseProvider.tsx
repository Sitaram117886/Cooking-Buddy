import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  createFavouritesRepository,
  createSettingsRepository,
  db,
  dbChangeNotifier,
  initializeDatabase,
  purgeExpiredRecentlyDeleted,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  type AllergyPreferenceRecord,
  type CookingBuddyDatabase,
  type CrossTabChangeNotifier,
  type FavouriteRecord,
  type PreferencesRecord,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast } from '@/utils/toast';
import { DatabaseContext, type DatabaseContextValue } from './databaseContext';

const initPromisesByDb = new WeakMap<CookingBuddyDatabase, Promise<void>>();

/**
 * Ensures `initializeDatabase()` runs at most once per database instance across
 * the application lifecycle, preventing redundant initialization from mounted hooks.
 */
function ensureDatabaseInitializedOnce(database: CookingBuddyDatabase): Promise<void> {
  const existing = initPromisesByDb.get(database);
  if (existing) {
    return existing;
  }
  const promise = initializeDatabase(database)
    .then(() => undefined)
    .catch((error: unknown) => {
      initPromisesByDb.delete(database);
      throw error;
    });
  initPromisesByDb.set(database, promise);
  return promise;
}

export interface DatabaseProviderProps {
  children: ReactNode;
  database?: CookingBuddyDatabase;
  notifier?: CrossTabChangeNotifier;
}

/**
 * Application-level database bootstrap and shared personal-state provider (Stage 4 Unit 3).
 * - Initializes IndexedDB once per app lifecycle.
 * - Shares favourites, preferences, and allergies across all mounted components in the same tab.
 * - Subscribes to BroadcastChannel `dbChangeNotifier` for cross-tab synchronization.
 */
export function DatabaseProvider({
  children,
  database = db,
  notifier = dbChangeNotifier,
}: DatabaseProviderProps) {
  const favouritesRepo = useMemo(
    () => createFavouritesRepository(database, notifier),
    [database, notifier],
  );
  const settingsRepo = useMemo(
    () => createSettingsRepository(database, notifier),
    [database, notifier],
  );

  const [isReady, setIsReady] = useState(false);
  const [dbError, setDbError] = useState<Error | null>(null);
  const [favouritesByRecipeId, setFavouritesByRecipeId] = useState<
    ReadonlyMap<string, FavouriteRecord>
  >(() => new Map());
  const [pendingFavouriteIds, setPendingFavouriteIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [preferences, setPreferences] = useState<PreferencesRecord | null>(null);
  const [allergies, setAllergies] = useState<readonly AllergyPreferenceRecord[]>([]);

  const favouritesRef = useRef(favouritesByRecipeId);
  const pendingRef = useRef(pendingFavouriteIds);

  useEffect(() => {
    favouritesRef.current = favouritesByRecipeId;
  }, [favouritesByRecipeId]);

  useEffect(() => {
    pendingRef.current = pendingFavouriteIds;
  }, [pendingFavouriteIds]);

  const loadSnapshot = useCallback(async () => {
    const [activeFavs, prefs, activeAllergies] = await Promise.all([
      favouritesRepo.listActive(),
      settingsRepo.getPreferences(),
      settingsRepo.listActiveAllergies(),
    ]);
    const favMap = new Map<string, FavouriteRecord>(activeFavs.map((f) => [f.recipeId, f]));
    setFavouritesByRecipeId(favMap);
    setPreferences(prefs);
    setAllergies(activeAllergies);
  }, [favouritesRepo, settingsRepo]);

  const refreshDiscoveryState = useCallback(async () => {
    await ensureDatabaseInitializedOnce(database);
    await loadSnapshot();
  }, [database, loadSnapshot]);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        await ensureDatabaseInitializedOnce(database);
        if (!active) return;
        // Blueprint §13.2: non-blocking bounded expiry cleanup on launch (retries next launch if interrupted)
        void purgeExpiredRecentlyDeleted(database, { batchSize: 100, notifier }).catch(() => {
          // Cleanup errors must never block app startup or discard remaining data.
        });
        await loadSnapshot();
        if (!active) return;
        setDbError(null);
        setIsReady(true);
      } catch (error) {
        if (!active) return;
        setDbError(error instanceof Error ? error : new Error('Database initialization failed.'));
        setIsReady(true);
      }
    })();

    const unsubscribe = notifier.subscribe((event) => {
      if (
        event.table === 'favourites' ||
        event.table === 'preferences' ||
        event.table === 'allergyPreferences' ||
        event.table === 'recentlyDeleted'
      ) {
        void loadSnapshot().catch(() => {
          // Cross-tab refresh error should never crash the active view.
        });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [database, notifier, loadSnapshot]);

  const toggleFavourite = useCallback(
    async (recipeId: string, recipeName?: string) => {
      if (pendingRef.current.has(recipeId)) {
        return;
      }

      const nextPending = new Set(pendingRef.current);
      nextPending.add(recipeId);
      setPendingFavouriteIds(nextPending);
      pendingRef.current = nextPending;

      const label = recipeName ? `"${recipeName}"` : 'Recipe';

      try {
        await ensureDatabaseInitializedOnce(database);
        const existing = favouritesRef.current.get(recipeId);

        if (existing) {
          const { deletedRecordId } = await favouritesRepo.removeFavourite(
            recipeId,
            existing.revision,
          );
          await loadSnapshot();
          showUndoToast(`Removed ${label} from favourites`, {
            onUndo: async () => {
              try {
                const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                  notifier,
                });
                await loadSnapshot();
                if (res.restored.length > 0) {
                  showSuccessToast(`Restored ${label} to favourites`);
                }
              } catch (undoError) {
                if (undoError instanceof RecordNotFoundError) {
                  const activeNow = await favouritesRepo.getByRecipeId(recipeId);
                  await loadSnapshot();
                  if (activeNow) {
                    // Already restored via manual re-favourite; benign no-op (Stage 8 audit fix).
                    return;
                  }
                }
                showErrorToast('Could not restore favourite. Please try again.');
              }
            },
          });
        } else {
          await favouritesRepo.addFavourite(recipeId);
          await loadSnapshot();
          showSuccessToast(`Saved ${label} to favourites`);
        }
      } catch {
        showErrorToast('Could not update favourites right now. Your saved data is unchanged.');
      } finally {
        const afterPending = new Set(pendingRef.current);
        afterPending.delete(recipeId);
        setPendingFavouriteIds(afterPending);
        pendingRef.current = afterPending;
      }
    },
    [database, favouritesRepo, loadSnapshot, notifier],
  );

  const value = useMemo<DatabaseContextValue>(
    () => ({
      database,
      notifier,
      isReady,
      dbError,
      favouritesByRecipeId,
      pendingFavouriteIds,
      preferences,
      allergies,
      toggleFavourite,
      refreshDiscoveryState,
    }),
    [
      database,
      notifier,
      isReady,
      dbError,
      favouritesByRecipeId,
      pendingFavouriteIds,
      preferences,
      allergies,
      toggleFavourite,
      refreshDiscoveryState,
    ],
  );

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}
