import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  createShoppingListsRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  StorageQuotaError,
  type CreateShoppingListItemInput,
  type DatabaseChangeEvent,
  type ShoppingListItemRecord,
  type ShoppingListRecord,
  type UpdateShoppingListItemInput,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';
import type { ShoppingListMutationResult } from './useShoppingLists';

export type ShoppingListDetailStatus = 'loading' | 'ready' | 'not_found' | 'error';

const RELEVANT_TABLES = new Set(['shoppingLists', 'shoppingListItems', 'recentlyDeleted']);

function formatItemError(error: unknown, fallback: string): string {
  if (error instanceof StorageQuotaError) {
    return 'Browser storage is full. Export a JSON backup and free storage before saving.';
  }
  if (error instanceof RevisionConflictError) {
    return 'This item changed in another tab. We refreshed to the latest version—please try again.';
  }
  if (error instanceof RecordNotFoundError) {
    return 'This shopping list or item is no longer available.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export function useShoppingListDetail(listId: string) {
  const { database, notifier } = useDatabaseContext();
  const repo = useMemo(
    () => createShoppingListsRepository(database, notifier),
    [database, notifier],
  );

  const [status, setStatus] = useState<ShoppingListDetailStatus>('loading');
  const [list, setList] = useState<ShoppingListRecord | null>(null);
  const [items, setItems] = useState<readonly ShoppingListItemRecord[]>([]);
  const [error, setError] = useState<Error | null>(null);

  const loadData = useCallback(async () => {
    const trimmedId = listId.trim();
    if (!trimmedId) {
      setList(null);
      setItems([]);
      setError(null);
      setStatus('not_found');
      return;
    }

    await initializeDatabase(database);
    const activeList = await repo.getListById(trimmedId);
    if (!activeList) {
      setList(null);
      setItems([]);
      setError(null);
      setStatus('not_found');
      return;
    }

    const activeItems = await repo.listItemsByListId(trimmedId);
    setList(activeList);
    setItems(activeItems);
    setError(null);
    setStatus('ready');
  }, [database, listId, repo]);

  const refresh = useCallback(async () => {
    try {
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error('Could not load shopping list.'));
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
        setError(err instanceof Error ? err : new Error('Could not load shopping list.'));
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

  const addItem = useCallback(
    async (
      input: CreateShoppingListItemInput,
    ): Promise<ShoppingListMutationResult<ShoppingListItemRecord>> => {
      if (!list) {
        return { ok: false, error: 'Shopping list is no longer available.' };
      }
      try {
        const added = await repo.addItem(list.listId, input);
        await loadData();
        showSuccessToast(`Added "${added.name}"`);
        return { ok: true, data: added };
      } catch (err: unknown) {
        if (err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        return { ok: false, error: formatItemError(err, 'Could not add item.') };
      }
    },
    [list, repo, loadData],
  );

  const updateItem = useCallback(
    async (
      itemId: string,
      expectedRevision: number,
      input: UpdateShoppingListItemInput,
    ): Promise<ShoppingListMutationResult<ShoppingListItemRecord>> => {
      try {
        const updated = await repo.updateItem(itemId, expectedRevision, input);
        await loadData();
        showSuccessToast(`Updated "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (err: unknown) {
        if (err instanceof RevisionConflictError || err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        return { ok: false, error: formatItemError(err, 'Could not update item.') };
      }
    },
    [repo, loadData],
  );

  const toggleItemPurchased = useCallback(
    async (item: ShoppingListItemRecord): Promise<ShoppingListMutationResult> => {
      try {
        await repo.toggleItemPurchased(item.itemId, item.revision);
        await loadData();
        return { ok: true };
      } catch (err: unknown) {
        if (err instanceof RevisionConflictError || err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        const message = formatItemError(err, 'Could not update item status.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [repo, loadData],
  );

  const deleteItem = useCallback(
    async (item: ShoppingListItemRecord): Promise<ShoppingListMutationResult> => {
      try {
        const result = await repo.softDeleteItem(item.itemId, item.revision);
        await loadData();
        showUndoToast(`Deleted "${item.name}"`, {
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
                showSuccessToast(`Restored "${item.name}"`);
              } else if (restored.skippedDependents.length > 0) {
                showWarningToast(
                  restored.skippedDependents[0]?.reason ?? `Could not restore "${item.name}".`,
                );
              }
            } catch (undoErr: unknown) {
              if (undoErr instanceof RecordNotFoundError) {
                showWarningToast('This item was already restored or permanently removed.');
              } else {
                showErrorToast(formatItemError(undoErr, 'Could not restore item.'));
              }
            }
          },
        });
        return { ok: true };
      } catch (err: unknown) {
        if (err instanceof RevisionConflictError || err instanceof RecordNotFoundError) {
          await loadData().catch(() => undefined);
        }
        const message = formatItemError(err, 'Could not delete item.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [database, notifier, repo, loadData],
  );

  return {
    status,
    list,
    items,
    error,
    refresh,
    addItem,
    updateItem,
    toggleItemPurchased,
    deleteItem,
  };
}
