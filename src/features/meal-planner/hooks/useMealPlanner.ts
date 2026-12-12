import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import {
  ConstraintViolationError,
  createMealPlannerRepository,
  initializeDatabase,
  RecordNotFoundError,
  restoreRecentlyDeletedRecord,
  RevisionConflictError,
  type CustomMealRecord,
  type MealPlanDay,
  type MealPlanEntryRecord,
  type MealSlot,
} from '@/database';
import {
  notifySameTabMealPlannerChange,
  ORDERED_MEAL_SLOTS,
  ORDERED_WEEKDAYS,
  subscribeSameTabMealPlannerChange,
} from '@/services/meal-planner';
import { showErrorToast, showSuccessToast, showUndoToast, showWarningToast } from '@/utils/toast';

export interface MealPlannerMutationResult<T = void> {
  readonly ok: boolean;
  readonly data?: T;
  readonly conflict?: boolean;
  readonly error?: string;
}

export interface AddRecipesToSlotItem {
  readonly recipeId: string;
  readonly servings: number;
}

export interface UseMealPlannerResult {
  readonly isLoading: boolean;
  readonly loadError: Error | null;
  readonly defaultServings: number;
  readonly entries: readonly MealPlanEntryRecord[];
  readonly customMeals: readonly CustomMealRecord[];
  readonly customMealById: ReadonlyMap<string, CustomMealRecord>;
  readonly entriesByDayAndSlot: ReadonlyMap<string, readonly MealPlanEntryRecord[]>;
  readonly countByDay: Readonly<Record<MealPlanDay, number>>;
  readonly totalEntryCount: number;
  readonly addRecipesToSlot: (
    day: MealPlanDay,
    mealSlot: MealSlot,
    items: readonly AddRecipesToSlotItem[],
  ) => Promise<{ addedCount: number; skippedDuplicateCount: number; failedCount: number }>;
  readonly addCustomMealToSlot: (
    day: MealPlanDay,
    mealSlot: MealSlot,
    customMealId: string,
    servings: number | null,
    mealName?: string,
  ) => Promise<MealPlannerMutationResult<MealPlanEntryRecord>>;
  readonly createCustomMeal: (
    name: string,
    description?: string | null,
  ) => Promise<MealPlannerMutationResult<CustomMealRecord>>;
  readonly updateCustomMeal: (
    customMealId: string,
    expectedRevision: number,
    name: string,
    description?: string | null,
  ) => Promise<MealPlannerMutationResult<CustomMealRecord>>;
  readonly deleteCustomMeal: (meal: CustomMealRecord) => Promise<MealPlannerMutationResult>;
  readonly updateEntryServings: (
    entry: MealPlanEntryRecord,
    servings: number | null,
  ) => Promise<MealPlannerMutationResult<MealPlanEntryRecord>>;
  readonly moveEntryWithinSlot: (
    day: MealPlanDay,
    mealSlot: MealSlot,
    entryId: string,
    direction: 'up' | 'down',
  ) => Promise<MealPlannerMutationResult>;
  readonly removeEntry: (
    entry: MealPlanEntryRecord,
    label?: string,
  ) => Promise<MealPlannerMutationResult>;
  readonly clearPlanner: () => Promise<MealPlannerMutationResult>;
  readonly refresh: () => Promise<void>;
}

const RELEVANT_TABLES = new Set([
  'mealPlanEntries',
  'customMeals',
  'preferences',
  'recentlyDeleted',
]);

export function makeDaySlotKey(day: MealPlanDay, mealSlot: MealSlot): string {
  return `${day}::${mealSlot}`;
}

/**
 * Loads all active Meal Planner entries and Custom Meals in one parallel batch,
 * enforces D05 optimistic revision safety, D09 duplicate rules, atomic reordering,
 * honest Undo recovery, and same-tab + cross-tab synchronization.
 */
export function useMealPlanner(): UseMealPlannerResult {
  const { database, notifier, preferences } = useDatabaseContext();
  const plannerRepo = useMemo(
    () => createMealPlannerRepository(database, notifier),
    [database, notifier],
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [entries, setEntries] = useState<readonly MealPlanEntryRecord[]>([]);
  const [customMeals, setCustomMeals] = useState<readonly CustomMealRecord[]>([]);

  const defaultServings = preferences?.defaultServings ?? 1;

  const loadAll = useCallback(async () => {
    await initializeDatabase(database);
    const [activeEntries, activeCustomMeals] = await Promise.all([
      plannerRepo.listAllActiveEntries(),
      plannerRepo.listActiveCustomMeals(),
    ]);
    setEntries(activeEntries);
    setCustomMeals(activeCustomMeals);
    setLoadError(null);
    setIsLoading(false);
  }, [database, plannerRepo]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await loadAll();
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(err instanceof Error ? err : new Error('Could not load Meal Planner.'));
        setIsLoading(false);
      }
    })();

    const unsubCrossTab = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadAll().catch(() => {
          // Cross-tab refresh errors must not crash active UI.
        });
      }
    });

    const unsubSameTab = subscribeSameTabMealPlannerChange(() => {
      void loadAll().catch(() => {
        // Same-tab refresh errors must not crash active UI.
      });
    });

    return () => {
      active = false;
      unsubCrossTab();
      unsubSameTab();
    };
  }, [loadAll, notifier]);

  const customMealById = useMemo(
    () => new Map<string, CustomMealRecord>(customMeals.map((m) => [m.customMealId, m])),
    [customMeals],
  );

  const entriesByDayAndSlot = useMemo<ReadonlyMap<string, readonly MealPlanEntryRecord[]>>(() => {
    const map = new Map<string, MealPlanEntryRecord[]>();
    for (const day of ORDERED_WEEKDAYS) {
      for (const slot of ORDERED_MEAL_SLOTS) {
        map.set(makeDaySlotKey(day, slot), []);
      }
    }
    for (const entry of entries) {
      const key = makeDaySlotKey(entry.day, entry.mealSlot);
      const list = map.get(key);
      if (list) {
        list.push(entry);
      } else {
        map.set(key, [entry]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position || a.entryId.localeCompare(b.entryId));
    }
    return map;
  }, [entries]);

  const countByDay = useMemo<Readonly<Record<MealPlanDay, number>>>(() => {
    const counts: Record<MealPlanDay, number> = {
      monday: 0,
      tuesday: 0,
      wednesday: 0,
      thursday: 0,
      friday: 0,
      saturday: 0,
      sunday: 0,
    };
    for (const entry of entries) {
      counts[entry.day] += 1;
    }
    return counts;
  }, [entries]);

  const addRecipesToSlot = useCallback(
    async (
      day: MealPlanDay,
      mealSlot: MealSlot,
      items: readonly AddRecipesToSlotItem[],
    ): Promise<{ addedCount: number; skippedDuplicateCount: number; failedCount: number }> => {
      if (items.length === 0) {
        return { addedCount: 0, skippedDuplicateCount: 0, failedCount: 0 };
      }

      let addedCount = 0;
      let skippedDuplicateCount = 0;
      let failedCount = 0;

      for (const item of items) {
        try {
          await plannerRepo.addEntry({
            day,
            mealSlot,
            recipeId: item.recipeId,
            servings: item.servings,
          });
          addedCount += 1;
        } catch (err) {
          if (
            err instanceof ConstraintViolationError &&
            err.constraint === 'unique_active_recipe_in_slot'
          ) {
            skippedDuplicateCount += 1;
          } else {
            failedCount += 1;
          }
        }
      }

      await loadAll();
      notifySameTabMealPlannerChange();

      if (addedCount > 0 && failedCount === 0) {
        const suffix =
          skippedDuplicateCount > 0 ? ` (${skippedDuplicateCount} already in this slot)` : '';
        showSuccessToast(
          `Added ${addedCount} ${addedCount === 1 ? 'recipe' : 'recipes'} to meal plan${suffix}`,
        );
      } else if (skippedDuplicateCount > 0 && failedCount === 0) {
        showWarningToast('Selected recipes are already planned in this meal slot.');
      } else if (failedCount > 0) {
        showErrorToast('Could not add one or more recipes to this meal slot.');
      }

      return { addedCount, skippedDuplicateCount, failedCount };
    },
    [plannerRepo, loadAll],
  );

  const addCustomMealToSlot = useCallback(
    async (
      day: MealPlanDay,
      mealSlot: MealSlot,
      customMealId: string,
      servings: number | null,
      mealName?: string,
    ): Promise<MealPlannerMutationResult<MealPlanEntryRecord>> => {
      try {
        const created = await plannerRepo.addEntry({
          day,
          mealSlot,
          customMealId,
          servings,
        });
        await loadAll();
        notifySameTabMealPlannerChange();
        showSuccessToast(`Added ${mealName ? `"${mealName}"` : 'custom meal'} to meal plan`);
        return { ok: true, data: created };
      } catch (err) {
        if (
          err instanceof ConstraintViolationError &&
          err.constraint === 'unique_active_custom_meal_in_slot'
        ) {
          const msg = 'This custom meal is already planned in this day and meal slot.';
          showWarningToast(msg);
          return { ok: false, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not schedule custom meal.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, loadAll],
  );

  const createCustomMeal = useCallback(
    async (
      name: string,
      description?: string | null,
    ): Promise<MealPlannerMutationResult<CustomMealRecord>> => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Custom meal name is required.' };
      }
      try {
        const created = await plannerRepo.createCustomMeal({
          name: trimmedName,
          description: description?.trim() ? description.trim() : null,
        });
        await loadAll();
        notifySameTabMealPlannerChange();
        showSuccessToast(`Created custom meal "${created.name}"`);
        return { ok: true, data: created };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not create custom meal.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, loadAll],
  );

  const updateCustomMeal = useCallback(
    async (
      customMealId: string,
      expectedRevision: number,
      name: string,
      description?: string | null,
    ): Promise<MealPlannerMutationResult<CustomMealRecord>> => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Custom meal name is required.' };
      }
      try {
        const updated = await plannerRepo.updateCustomMeal(customMealId, expectedRevision, {
          name: trimmedName,
          description: description?.trim() ? description.trim() : null,
        });
        await loadAll();
        notifySameTabMealPlannerChange();
        showSuccessToast(`Updated custom meal "${updated.name}"`);
        return { ok: true, data: updated };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This custom meal changed in another tab. Latest version loaded.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not update custom meal.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, loadAll],
  );

  const deleteCustomMeal = useCallback(
    async (meal: CustomMealRecord): Promise<MealPlannerMutationResult> => {
      try {
        const { deletedRecordId } = await plannerRepo.softDeleteCustomMeal(
          meal.customMealId,
          meal.revision,
        );
        await loadAll();
        notifySameTabMealPlannerChange();
        showUndoToast(`Deleted custom meal "${meal.name}"`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabMealPlannerChange();
              await loadAll();
              if (res.restored.length > 0 && res.skippedDependents.length === 0) {
                showSuccessToast(`Restored custom meal "${meal.name}"`);
              } else if (res.restored.length > 0) {
                showWarningToast(
                  `Restored "${meal.name}", though ${res.skippedDependents.length} conflicting scheduled entry could not be restored.`,
                );
              } else {
                showWarningToast(`Could not restore "${meal.name}" due to a conflict.`);
              }
            } catch (undoErr) {
              if (undoErr instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or custom meal was already restored.');
                return;
              }
              showErrorToast('Could not restore custom meal. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This custom meal changed in another tab before deletion.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not delete custom meal.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, database, notifier, loadAll],
  );

  const updateEntryServings = useCallback(
    async (
      entry: MealPlanEntryRecord,
      servings: number | null,
    ): Promise<MealPlannerMutationResult<MealPlanEntryRecord>> => {
      try {
        const updated = await plannerRepo.updateEntry(entry.entryId, entry.revision, { servings });
        await loadAll();
        notifySameTabMealPlannerChange();
        return { ok: true, data: updated };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This planned meal changed in another tab. Latest servings loaded.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not update meal servings.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, loadAll],
  );

  const moveEntryWithinSlot = useCallback(
    async (
      day: MealPlanDay,
      mealSlot: MealSlot,
      entryId: string,
      direction: 'up' | 'down',
    ): Promise<MealPlannerMutationResult> => {
      const slotEntries = [...(entriesByDayAndSlot.get(makeDaySlotKey(day, mealSlot)) ?? [])];
      const currentIndex = slotEntries.findIndex((e) => e.entryId === entryId);
      if (currentIndex < 0) return { ok: false, error: 'Entry not found.' };
      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= slotEntries.length) {
        return { ok: true };
      }

      const [moved] = slotEntries.splice(currentIndex, 1);
      if (!moved) return { ok: false, error: 'Entry not found.' };
      slotEntries.splice(targetIndex, 0, moved);

      try {
        await plannerRepo.reorderSlot(
          day,
          mealSlot,
          slotEntries.map((item) => ({
            entryId: item.entryId,
            expectedRevision: item.revision,
          })),
        );
        await loadAll();
        notifySameTabMealPlannerChange();
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError || err instanceof ConstraintViolationError) {
          await loadAll();
          const msg = 'Meal order changed in another tab. Refreshed latest order.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not reorder meals.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [entriesByDayAndSlot, plannerRepo, loadAll],
  );

  const removeEntry = useCallback(
    async (entry: MealPlanEntryRecord, label?: string): Promise<MealPlannerMutationResult> => {
      const text = label ? `"${label}"` : 'meal';
      try {
        const { deletedRecordId } = await plannerRepo.removeEntry(entry.entryId, entry.revision);
        await loadAll();
        notifySameTabMealPlannerChange();
        showUndoToast(`Removed ${text} from meal plan`, {
          onUndo: async () => {
            try {
              const res = await restoreRecentlyDeletedRecord(database, deletedRecordId, {
                notifier,
              });
              notifySameTabMealPlannerChange();
              await loadAll();
              if (res.restored.length > 0) {
                showSuccessToast(`Restored ${text} to meal plan`);
              } else if (res.skippedDependents.length > 0) {
                showWarningToast(
                  `${text} is already planned in this slot or its custom meal was deleted.`,
                );
              }
            } catch (undoErr) {
              if (undoErr instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or entry was already restored.');
                return;
              }
              showErrorToast('Could not restore meal plan entry. Please try again.');
            }
          },
        });
        return { ok: true };
      } catch (err) {
        if (err instanceof RevisionConflictError) {
          await loadAll();
          const msg = 'This planned meal changed in another tab before removal.';
          showWarningToast(msg);
          return { ok: false, conflict: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : 'Could not remove meal.';
        showErrorToast(msg);
        return { ok: false, error: msg };
      }
    },
    [plannerRepo, database, notifier, loadAll],
  );

  const clearPlanner = useCallback(async (): Promise<MealPlannerMutationResult> => {
    try {
      const { groupId, clearedCount } = await plannerRepo.clearPlanner();
      await loadAll();
      notifySameTabMealPlannerChange();

      if (clearedCount === 0) {
        showWarningToast('Meal planner is already empty.');
        return { ok: true };
      }

      showUndoToast(
        `Cleared ${clearedCount} planned ${clearedCount === 1 ? 'meal' : 'meals'} (recoverable for 30 days)`,
        {
          onUndo: async () => {
            try {
              const res = await plannerRepo.restoreClearedPlanner(groupId);
              notifySameTabMealPlannerChange();
              await loadAll();
              if (res.restored.length > 0 && res.skippedDependents.length === 0) {
                showSuccessToast(
                  `Restored ${res.restored.length} planned ${res.restored.length === 1 ? 'meal' : 'meals'}`,
                );
              } else if (res.restored.length > 0) {
                showWarningToast(
                  `Restored ${res.restored.length} meals; ${res.skippedDependents.length} conflicting entry could not be restored.`,
                );
              } else {
                showWarningToast('Cleared meals could not be restored due to conflicts.');
              }
            } catch (undoErr) {
              if (undoErr instanceof RecordNotFoundError) {
                await loadAll();
                showWarningToast('Undo window expired or cleared meals were already restored.');
                return;
              }
              showErrorToast('Could not restore cleared meal plan.');
            }
          },
        },
      );
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not clear meal planner.';
      showErrorToast(msg);
      return { ok: false, error: msg };
    }
  }, [plannerRepo, loadAll]);

  return {
    isLoading,
    loadError,
    defaultServings,
    entries,
    customMeals,
    customMealById,
    entriesByDayAndSlot,
    countByDay,
    totalEntryCount: entries.length,
    addRecipesToSlot,
    addCustomMealToSlot,
    createCustomMeal,
    updateCustomMeal,
    deleteCustomMeal,
    updateEntryServings,
    moveEntryWithinSlot,
    removeEntry,
    clearPlanner,
    refresh: loadAll,
  };
}
