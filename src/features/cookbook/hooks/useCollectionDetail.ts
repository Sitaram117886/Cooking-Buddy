import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  ConstraintViolationError,
  createCollectionsRepository,
  createPersonalRatingsRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  StorageQuotaError,
  type CollectionRecipeRecord,
  type CollectionRecord,
  type PersonalRatingRecord,
  type UpdateCollectionInput,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';
import { notifySameTabCookbookChange, subscribeSameTabCookbookChange } from './sameTabSync';
import type { CookbookMutationResult } from './useCookbookData';

export interface AddRecipesBatchResult {
  readonly addedCount: number;
  readonly skippedDuplicateCount: number;
  readonly failedCount: number;
}

export interface UseCollectionDetailResult {
  readonly status: 'loading' | 'ready' | 'not_found' | 'error';
  readonly collection: CollectionRecord | null;
  readonly memberships: readonly CollectionRecipeRecord[];
  readonly memberRecipeIds: ReadonlySet<string>;
  readonly ratingByRecipeId: ReadonlyMap<string, PersonalRatingRecord>;
  readonly error: Error | null;
  readonly updateCollection: (
    expectedRevision: number,
    input: UpdateCollectionInput,
  ) => Promise<CookbookMutationResult<CollectionRecord>>;
  readonly deleteCollection: () => Promise<CookbookMutationResult>;
  readonly addRecipes: (recipeIds: readonly string[]) => Promise<AddRecipesBatchResult>;
  readonly removeRecipe: (
    membership: CollectionRecipeRecord,
    recipeName?: string,
  ) => Promise<CookbookMutationResult>;
  readonly refresh: () => Promise<void>;
}

const RELEVANT_TABLES = new Set([
  'collections',
  'collectionRecipes',
  'personalRatings',
  'recentlyDeleted',
]);

/**
 * Loads and manages a single collection detail view (`/cookbook/collections/:collectionId`),
 * supporting multi-recipe addition (S8-D4), membership removal with honest Undo,
 * cover/metadata editing, collection soft-deletion + Undo, and cross-tab refresh.
 */
export function useCollectionDetail(collectionId: string): UseCollectionDetailResult {
  const { database, notifier } = useDatabaseContext();
  const trimmedId = collectionId.trim();

  const collectionsRepo = useMemo(
    () => createCollectionsRepository(database, notifier),
    [database, notifier],
  );
  const ratingsRepo = useMemo(
    () => createPersonalRatingsRepository(database, notifier),
    [database, notifier],
  );

  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [collection, setCollection] = useState<CollectionRecord | null>(null);
  const [memberships, setMemberships] = useState<readonly CollectionRecipeRecord[]>([]);
  const [ratings, setRatings] = useState<readonly PersonalRatingRecord[]>([]);
  const [error, setError] = useState<Error | null>(null);

  const loadAll = useCallback(async () => {
    if (!trimmedId) {
      setCollection(null);
      setMemberships([]);
      setRatings([]);
      setError(null);
      setLoadedKey(trimmedId);
      return;
    }

    await initializeDatabase(database);
    const found = await collectionsRepo.getById(trimmedId);
    if (!found) {
      setCollection(null);
      setMemberships([]);
      setError(null);
      setLoadedKey(trimmedId);
      return;
    }

    const [activeMemberships, activeRatings] = await Promise.all([
      collectionsRepo.listRecipesInCollection(trimmedId),
      ratingsRepo.listAllActive(),
    ]);

    setCollection(found);
    setMemberships(activeMemberships);
    setRatings(activeRatings);
    setError(null);
    setLoadedKey(trimmedId);
  }, [database, trimmedId, collectionsRepo, ratingsRepo]);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        await loadAll();
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err : new Error('Could not load collection details.'));
        setLoadedKey(trimmedId);
      }
    })();

    const unsubscribeCrossTab = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadAll().catch(() => {
          // Cross-tab refresh errors must not crash active UI.
        });
      }
    });

    const unsubscribeSameTab = subscribeSameTabCookbookChange(() => {
      void loadAll().catch(() => {
        // Same-tab refresh errors must not crash active UI.
      });
    });

    return () => {
      active = false;
      unsubscribeCrossTab();
      unsubscribeSameTab();
    };
  }, [loadAll, notifier, trimmedId]);

  const memberRecipeIds = useMemo(() => new Set(memberships.map((m) => m.recipeId)), [memberships]);

  const ratingByRecipeId = useMemo(() => new Map(ratings.map((r) => [r.recipeId, r])), [ratings]);

  const updateCollection = useCallback(
    async (
      expectedRevision: number,
      input: UpdateCollectionInput,
    ): Promise<CookbookMutationResult<CollectionRecord>> => {
      if (!trimmedId) {
        return { ok: false, error: 'Collection ID is missing.' };
      }
      if (input.name !== undefined && input.name.trim().length === 0) {
        return { ok: false, error: 'Collection name is required.' };
      }

      try {
        const updated = await collectionsRepo.updateCollection(trimmedId, expectedRevision, {
          ...input,
          name: input.name !== undefined ? input.name.trim() : undefined,
          description:
            input.description !== undefined
              ? input.description && input.description.trim().length > 0
                ? input.description.trim()
                : null
              : undefined,
        });
        await loadAll();
        showSuccessToast(`Updated collection "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg =
            'This collection was updated in another tab. Latest details have been loaded.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const isQuota = err instanceof StorageQuotaError;
        const message = isQuota
          ? 'Browser storage is full. Free some space or choose a smaller cover image.'
          : err instanceof Error
            ? err.message
            : 'Could not update collection.';
        showErrorToast(message);
        return { ok: false, quotaExceeded: isQuota, error: message };
      }
    },
    [trimmedId, collectionsRepo, loadAll],
  );

  const deleteCollection = useCallback(async (): Promise<CookbookMutationResult> => {
    if (!collection) {
      return { ok: false, error: 'Collection not found.' };
    }
    const snapshot = collection;
    try {
      const { deletedRecordId } = await collectionsRepo.softDeleteCollection(
        snapshot.collectionId,
        snapshot.revision,
      );
      await loadAll();
      showUndoToast(`Deleted collection "${snapshot.name}"`, {
        onUndo: async () => {
          try {
            const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
              notifier,
            });
            notifySameTabCookbookChange();
            await loadAll();
            if (res.restored.length > 0 && res.skippedDependents.length === 0) {
              showSuccessToast(`Restored collection "${snapshot.name}"`);
            } else if (res.restored.length > 0) {
              showWarningToast(
                `Restored "${snapshot.name}", but ${res.skippedDependents.length} conflicting link(s) were skipped.`,
              );
            } else {
              showWarningToast(`Could not restore "${snapshot.name}" because of a conflict.`);
            }
          } catch (undoError) {
            if (undoError instanceof RecordNotFoundError) {
              await loadAll();
              showWarningToast('Undo window expired or collection was already restored.');
              return;
            }
            showErrorToast('Could not restore collection. Please try again.');
          }
        },
      });
      return { ok: true };
    } catch (err) {
      if (err instanceof RevisionConflictError) {
        await loadAll();
        const msg = 'This collection changed in another tab before deletion. Refreshed details.';
        showWarningToast(msg);
        return { ok: false, conflict: true, error: msg };
      }
      const message = err instanceof Error ? err.message : 'Could not delete collection.';
      showErrorToast(message);
      return { ok: false, error: message };
    }
  }, [collection, collectionsRepo, database, notifier, loadAll]);

  const addRecipes = useCallback(
    async (recipeIds: readonly string[]): Promise<AddRecipesBatchResult> => {
      if (!trimmedId || recipeIds.length === 0) {
        return { addedCount: 0, skippedDuplicateCount: 0, failedCount: 0 };
      }

      const uniqueIds = Array.from(new Set(recipeIds.map((id) => id.trim()).filter(Boolean)));
      let addedCount = 0;
      let skippedDuplicateCount = 0;
      let failedCount = 0;

      for (const recipeId of uniqueIds) {
        try {
          await collectionsRepo.addRecipeToCollection(trimmedId, recipeId);
          addedCount += 1;
        } catch (err) {
          if (
            err instanceof ConstraintViolationError &&
            err.constraint === 'unique_active_collection_recipe'
          ) {
            skippedDuplicateCount += 1;
          } else {
            failedCount += 1;
          }
        }
      }

      await loadAll();

      if (addedCount > 0 && failedCount === 0) {
        const suffix =
          skippedDuplicateCount > 0 ? ` (${skippedDuplicateCount} already in collection)` : '';
        showSuccessToast(
          `Added ${addedCount} ${addedCount === 1 ? 'recipe' : 'recipes'} to collection${suffix}`,
        );
      } else if (addedCount > 0 && failedCount > 0) {
        showWarningToast(
          `Added ${addedCount} ${addedCount === 1 ? 'recipe' : 'recipes'}, but ${failedCount} could not be added.`,
        );
      } else if (skippedDuplicateCount > 0 && failedCount === 0) {
        showWarningToast('Selected recipes are already in this collection.');
      } else if (failedCount > 0) {
        showErrorToast('Could not add selected recipes to this collection.');
      }

      return { addedCount, skippedDuplicateCount, failedCount };
    },
    [trimmedId, collectionsRepo, loadAll],
  );

  const removeRecipe = useCallback(
    async (
      membership: CollectionRecipeRecord,
      recipeName?: string,
    ): Promise<CookbookMutationResult> => {
      const label = recipeName ? `"${recipeName}"` : 'recipe';
      try {
        const { deletedRecordId } = await collectionsRepo.removeRecipeFromCollection(
          membership.id,
          membership.revision,
        );
        await loadAll();
        showUndoToast(`Removed ${label} from collection`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              await loadAll();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored ${label} to collection`);
              } else if (res.skippedDependents.length > 0) {
                showWarningToast(
                  `${label} is already in this collection or the collection is no longer active.`,
                );
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or recipe was already restored.');
                return;
              }
              showErrorToast('Could not restore recipe to collection. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'Collection membership changed in another tab. Refreshed latest list.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = err instanceof Error ? err.message : 'Could not remove recipe.';
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [collectionsRepo, database, notifier, loadAll],
  );

  const status: UseCollectionDetailResult['status'] =
    loadedKey !== trimmedId ? 'loading' : error ? 'error' : collection ? 'ready' : 'not_found';

  return {
    status,
    collection,
    memberships,
    memberRecipeIds,
    ratingByRecipeId,
    error,
    updateCollection,
    deleteCollection,
    addRecipes,
    removeRecipe,
    refresh: loadAll,
  };
}
