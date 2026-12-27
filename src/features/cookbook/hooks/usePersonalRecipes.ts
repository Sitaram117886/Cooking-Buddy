import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  createPersonalRecipesRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  StorageQuotaError,
  type CreatePersonalRecipeInput,
  type PersonalRecipeRecord,
  type UpdatePersonalRecipeInput,
} from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';
import { notifySameTabCookbookChange, subscribeSameTabCookbookChange } from './sameTabSync';

export interface PersonalRecipeMutationResult<T = void> {
  readonly ok: boolean;
  readonly data?: T;
  readonly conflict?: boolean;
  readonly quotaExceeded?: boolean;
  readonly error?: string;
}

function formatPersonalRecipeError(error: unknown, fallback: string): string {
  if (error instanceof StorageQuotaError) {
    return 'Browser storage is full. Your recipe draft has been kept on screen — free some storage space or export a backup, then try saving again.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/**
 * Provides create, update, and soft-delete actions for personal recipes with
 * revision safety, StorageQuotaError preservation (MR-D10), and 6-second Undo recovery (MR-D1).
 */
export function usePersonalRecipeActions() {
  const { database, notifier } = useDatabaseContext();
  const repo = useMemo(
    () => createPersonalRecipesRepository(database, notifier),
    [database, notifier],
  );

  const createRecipe = useCallback(
    async (
      input: CreatePersonalRecipeInput,
    ): Promise<PersonalRecipeMutationResult<PersonalRecipeRecord>> => {
      try {
        await initializeDatabase(database);
        const created = await repo.createRecipe(input);
        notifySameTabCookbookChange();
        showSuccessToast(`Created personal recipe "${created.name}"`);
        return { ok: true, data: created };
      } catch (error) {
        const isQuota = error instanceof StorageQuotaError;
        const message = formatPersonalRecipeError(
          error,
          'Could not save your personal recipe. Your draft is still intact on screen.',
        );
        showErrorToast(message);
        return { ok: false, quotaExceeded: isQuota, error: message };
      }
    },
    [database, repo],
  );

  const updateRecipe = useCallback(
    async (
      recipeId: string,
      expectedRevision: number,
      input: UpdatePersonalRecipeInput,
    ): Promise<PersonalRecipeMutationResult<PersonalRecipeRecord>> => {
      try {
        await initializeDatabase(database);
        const updated = await repo.updateRecipe(recipeId, expectedRevision, input);
        notifySameTabCookbookChange();
        showSuccessToast(`Saved changes to "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          const msg =
            'This recipe was updated in another tab. Review the latest saved version before saving again.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const isQuota = error instanceof StorageQuotaError;
        const message = formatPersonalRecipeError(
          error,
          'Could not update your personal recipe. Your edits are still intact on screen.',
        );
        showErrorToast(message);
        return { ok: false, quotaExceeded: isQuota, error: message };
      }
    },
    [database, repo],
  );

  const deleteRecipe = useCallback(
    async (recipe: PersonalRecipeRecord): Promise<PersonalRecipeMutationResult> => {
      try {
        await initializeDatabase(database);
        const { deletedRecordId } = await repo.softDeleteRecipe(recipe.recipeId, recipe.revision);
        notifySameTabCookbookChange();
        showUndoToast(`Deleted "${recipe.name}"`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabCookbookChange();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored "${recipe.name}"`);
              } else {
                showWarningToast(`Could not restore "${recipe.name}" because of a conflict.`);
              }
            } catch (undoError) {
              if (undoError instanceof RecordNotFoundError) {
                notifySameTabCookbookChange();
                showWarningToast('Undo window expired or recipe was already restored.');
                return;
              }
              showErrorToast('Could not restore personal recipe. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof RevisionConflictError) {
          notifySameTabCookbookChange();
          const msg = 'This recipe changed in another tab before deletion. Please try again.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const message = formatPersonalRecipeError(error, 'Could not delete personal recipe.');
        showErrorToast(message);
        return { ok: false, error: message };
      }
    },
    [database, notifier, repo],
  );

  return {
    createRecipe,
    updateRecipe,
    deleteRecipe,
  };
}

/**
 * Loads a single active personal recipe by ID and keeps it synced across tabs and same-tab mutations.
 */
export function usePersonalRecipeDetail(recipeId: string | undefined) {
  const { database, notifier } = useDatabaseContext();
  const repo = useMemo(
    () => createPersonalRecipesRepository(database, notifier),
    [database, notifier],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [recipe, setRecipe] = useState<PersonalRecipeRecord | null>(null);

  const loadRecipe = useCallback(async () => {
    if (!recipeId) {
      setRecipe(null);
      setLoadError(null);
      setIsLoading(false);
      return;
    }
    try {
      await initializeDatabase(database);
      const found = await repo.getById(recipeId);
      setRecipe(found ?? null);
      setLoadError(null);
    } catch (error: unknown) {
      // Invalid non-myrec_* IDs resolve gracefully as not found rather than throwing an error screen
      if (error instanceof Error && error.name === 'ValidationError') {
        setRecipe(null);
        setLoadError(null);
      } else {
        setLoadError(
          error instanceof Error ? error : new Error('Could not load this personal recipe.'),
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [database, recipeId, repo]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadRecipe();
    })();

    const unsubCrossTab = notifier.subscribe((event) => {
      if (event.table === 'personalRecipes' || event.table === 'recentlyDeleted') {
        void loadRecipe();
      }
    });

    const unsubSameTab = subscribeSameTabCookbookChange(() => {
      void loadRecipe();
    });

    return () => {
      active = false;
      unsubCrossTab();
      unsubSameTab();
    };
  }, [loadRecipe, notifier]);

  return {
    isLoading,
    loadError,
    recipe,
    refresh: loadRecipe,
  };
}
