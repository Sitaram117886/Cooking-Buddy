import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  ConstraintViolationError,
  createShoppingListsRepository,
  initializeDatabase,
  MAX_ACTIVE_SHOPPING_LISTS,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  StorageQuotaError,
  type CreateShoppingListInput,
  type DatabaseChangeEvent,
  type ShoppingListItemRecord,
  type ShoppingListRecord,
  type UpdateShoppingListInput,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';

export type ShoppingListsStatus = 'loading' | 'ready' | 'error';

export type ShoppingListMutationResult<T = void> =
  { readonly ok: true; readonly data?: T } | { readonly ok: false; readonly error: string };

const RELEVANT_TABLES = new Set(['shoppingLists', 'shoppingListItems', 'recentlyDeleted']);

function formatMutationError(error: unknown, fallback: string): string {
  if (error instanceof StorageQuotaError) {
    return 'Browser storage is full. Export a JSON backup and free storage before saving.';
  }
  if (error instanceof RevisionConflictError) {
    return 'This shopping list changed in another tab. We refreshed to the latest version—please try again.';
  }
  if (error instanceof ConstraintViolationError) {
    return error.message;
  }
  if (error instanceof RecordNotFoundError) {
    return 'This shopping list is no longer available.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function useShoppingLists() {
  const { database, notifier } = useDatabaseContext();
  const repo = useMemo(
    () => createShoppingListsRepository(database, notifier),
    [database, notifier],
  );

  const [status, setStatus] = useState<ShoppingListsStatus>('loading');
  const [lists, setLists] = useState<readonly ShoppingListRecord[]>([]);
  const [allItems, setAllItems] = useState<readonly ShoppingListItemRecord[]>([]);
  const [error, setError] = useState<Error | null>(null);

  const loadData = useCallback(async () => {
    await initializeDatabase(database);
    const [activeLists, activeItems] = await Promise.all([
      repo.listActiveLists(),
      repo.listAllActiveItems(),
    ]);
    setLists(activeLists);
    setAllItems(activeItems);
    setError(null);
    setStatus('ready');
  }, [database, repo]);

  const refresh = useCallback(async () => {
    try {
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error('Could not load shopping lists.'));
      setStatus('error');
    }
  }, [loadData]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await loadData();
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err : new Error('Could not load shopping lists.'));
        setStatus('error');
      }
    })();

    const onDbChange = (event: DatabaseChangeEvent) => {
      if (!RELEVANT_TABLES.has(event.table)) return;
      void loadData().catch(() => {
        // Reactive refresh failure must not crash mounted view.
      });
    };

    const unsubCrossTab = notifier.subscribe(onDbChange);
    const unsubLocal = notifier.subscribeLocal(onDbChange);
    return () => {
      active = false;
      unsubCrossTab();
      unsubLocal();
    };
  }, [loadData, notifier]);

  const itemsByListId = useMemo<ReadonlyMap<string, readonly ShoppingListItemRecord[]>>(() => {
    const map = new Map<string, ShoppingListItemRecord[]>();
    for (const item of allItems) {
      const bucket = map.get(item.listId);
      if (bucket) {
        bucket.push(item);
      } else {
        map.set(item.listId, [item]);
      }
    }
    return map;
  }, [allItems]);

  const createList = useCallback(
    async (
      input: CreateShoppingListInput,
    ): Promise<ShoppingListMutationResult<ShoppingListRecord>> => {
      try {
        const created = await repo.createList(input);
        await loadData();
        showSuccessToast(`Created "${created.name}"`);
        return { ok: true, data: created };
      } catch (err: unknown) {
        if (err instanceof ConstraintViolationError) {
          await loadData().catch(() => undefined);
        }
        const message = formatMutationError(err, 'Could not create shopping list.');
        return { ok: false, error: message };
      }
    },
    [repo, loadData],
  );

  const updateList = useCallback(
    async (
      listId: string,
      expectedRevision: number,
      input: UpdateShoppingListInput,
    ): Promise<ShoppingListMutationResult<ShoppingListRecord>> => {
      try {
        const updated = await repo.updateList(listId, expectedRevision, input);
        await loadData();
        showSuccessToast(`Updated "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (err: unknown) {
        if (err instanceof RevisionConflictError || err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        const message = formatMutationError(err, 'Could not update shopping list.');
        return { ok: false, error: message };
      }
    },
    [repo, loadData],
  );

  const deleteList = useCallback(
    async (list: ShoppingListRecord): Promise<ShoppingListMutationResult> => {
      try {
        const result = await repo.softDeleteList(list.listId, list.revision);
        await loadData();
        showUndoToast(`Deleted "${list.name}"`, {
          duration: 6000,
          description: 'You can also restore it from Recently Deleted for 30 days.',
          onUndo: async () => {
            try {
              const restored = await restoreRecentlyDeletedRecord(
                database,
                result.deletedRecordId,
                { notifier },
              );
              await loadData();
              if (restored.restored.length > 0) {
                showSuccessToast(`Restored "${list.name}"`);
              } else if (restored.skippedDependents.length > 0) {
                showWarningToast(
                  restored.skippedDependents[0]?.reason ?? `Could not restore "${list.name}".`,
                );
              }
            } catch (undoErr: unknown) {
              if (undoErr instanceof RecordNotFoundError) {
                showWarningToast('This shopping list was already restored or permanently removed.');
              } else {
                showErrorToast(formatMutationError(undoErr, 'Could not restore shopping list.'));
              }
            }
          },
        });
        return { ok: true };
      } catch (err: unknown) {
        if (err instanceof RevisionConflictError || err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        const message = formatMutationError(err, 'Could not delete shopping list.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [database, notifier, repo, loadData],
  );

  return {
    status,
    lists,
    itemsByListId,
    activeListCount: lists.length,
    maxLists: MAX_ACTIVE_SHOPPING_LISTS,
    isAtListLimit: lists.length >= MAX_ACTIVE_SHOPPING_LISTS,
    error,
    refresh,
    createList,
    updateList,
    deleteList,
  };
}
