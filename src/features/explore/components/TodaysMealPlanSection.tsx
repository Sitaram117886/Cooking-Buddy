import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, CalendarDays, Utensils } from 'lucide-react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import { PageSection } from '@/components/common';
import { Badge, Surface } from '@/components/ui';
import { buildRecipeDetailsPath, ROUTES } from '@/constants/routes';
import {
  createMealPlannerRepository,
  initializeDatabase,
  type CustomMealRecord,
  type MealPlanEntryRecord,
  type MealSlot,
} from '@/database';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import {
  formatLocalDisplayDate,
  getCurrentLocalWeekday,
  getLocalDateForWeekday,
  MEAL_SLOT_LABELS,
  ORDERED_MEAL_SLOTS,
  subscribeSameTabMealPlannerChange,
  WEEKDAY_LABELS,
} from '@/services/meal-planner';

export interface TodaysMealPlanSectionProps {
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly isCatalogueReady: boolean;
}

const RELEVANT_TABLES = new Set(['mealPlanEntries', 'customMeals', 'recentlyDeleted']);

/**
 * Compact, read-only Today's Meal Plan section placed directly on ExplorePage (`/`)
 * in exact position #2 (S9-UI-2):
 *   1. Hero + Search -> 2. Today's Meal Plan -> 3. Browse by Cuisine -> 4. Featured Collections -> 5. Quick & Easy Recipes
 *
 * Uses the exact same Meal Planner repository and local device weekday/date helpers as `/meal-planner`
 * (single source of truth), refreshes live on same-tab and cross-tab changes, and stays calm & compact.
 */
export function TodaysMealPlanSection({
  recipeById,
  isCatalogueReady,
}: TodaysMealPlanSectionProps) {
  const { database, notifier } = useDatabaseContext();
  const repo = useMemo(() => createMealPlannerRepository(database, notifier), [database, notifier]);

  const todayWeekday = useMemo(() => getCurrentLocalWeekday(), []);
  const todayDisplayDate = useMemo(
    () => formatLocalDisplayDate(getLocalDateForWeekday(todayWeekday)),
    [todayWeekday],
  );
  const todayLabel = WEEKDAY_LABELS[todayWeekday];

  const [entries, setEntries] = useState<readonly MealPlanEntryRecord[]>([]);
  const [customMealsById, setCustomMealsById] = useState<ReadonlyMap<string, CustomMealRecord>>(
    () => new Map(),
  );
  const [isLoaded, setIsLoaded] = useState(false);

  const loadTodayPlan = useCallback(async () => {
    try {
      await initializeDatabase(database);
      const [allEntries, customMeals] = await Promise.all([
        repo.listAllActiveEntries(),
        repo.listActiveCustomMeals(),
      ]);
      const todays = allEntries
        .filter((e) => e.day === todayWeekday)
        .sort((a, b) => a.position - b.position);
      setEntries(todays);
      setCustomMealsById(new Map(customMeals.map((m) => [m.customMealId, m])));
    } catch {
      // Never block Explore rendering if local storage is temporarily unavailable
      setEntries([]);
      setCustomMealsById(new Map());
    } finally {
      setIsLoaded(true);
    }
  }, [database, repo, todayWeekday]);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadTodayPlan();
    })();

    const unsubCrossTab = notifier.subscribe((event) => {
      if (RELEVANT_TABLES.has(event.table)) {
        void loadTodayPlan();
      }
    });

    const unsubSameTab = subscribeSameTabMealPlannerChange(() => {
      void loadTodayPlan();
    });

    return () => {
      active = false;
      unsubCrossTab();
      unsubSameTab();
    };
  }, [loadTodayPlan, notifier]);

  const populatedSlots = useMemo(() => {
    const grouped = new Map<MealSlot, MealPlanEntryRecord[]>();
    for (const slot of ORDERED_MEAL_SLOTS) {
      grouped.set(slot, []);
    }
    for (const entry of entries) {
      grouped.get(entry.mealSlot)?.push(entry);
    }
    return ORDERED_MEAL_SLOTS.map((slot) => ({
      slot,
      label: MEAL_SLOT_LABELS[slot],
      items: grouped.get(slot) ?? [],
    })).filter((group) => group.items.length > 0);
  }, [entries]);

  return (
    <PageSection
      id="todays-meal-plan"
      title="Today's Meal Plan"
      description={`${todayLabel}, ${todayDisplayDate} · Read-only snapshot from your weekly Meal Planner`}
      actions={
        <Link
          to={ROUTES.MEAL_PLANNER}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--color-accent-primary-hover)] no-underline hover:underline"
        >
          <span>View full meal plan</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      {!isLoaded ? (
        <div
          key="todays-meal-plan-loading"
          role="status"
          aria-busy="true"
          aria-label="Loading today's meal plan"
          className="min-h-[128px] rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[image:var(--bg-card-gradient)] p-4 sm:min-h-[84px] sm:p-5"
        >
          <span className="sr-only">Loading today&apos;s meal plan…</span>
        </div>
      ) : populatedSlots.length === 0 ? (
        <Surface
          key="todays-meal-plan-empty"
          variant="card"
          padding="md"
          radius="lg"
          data-testid="todays-meal-plan-empty"
          className="flex min-h-[128px] flex-col items-start justify-between gap-3 sm:min-h-[84px] sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--cb-cream-100)] text-[var(--color-accent-primary)] ring-1 ring-[var(--color-border-subtle)]"
            >
              <CalendarDays className="h-5 w-5" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                Nothing planned for today yet
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Add recipes or custom meals for {todayLabel} in your weekly Meal Planner.
              </p>
            </div>
          </div>

          <Link
            to={ROUTES.MEAL_PLANNER}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-primary)] no-underline transition-colors hover:bg-[var(--cb-beige-200)]"
          >
            <span>Plan today&apos;s meals</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Surface>
      ) : (
        <div
          data-testid="todays-meal-plan-grid"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {populatedSlots.map((group) => (
            <Surface
              key={group.slot}
              variant="card"
              padding="sm"
              radius="lg"
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-1.5">
                <h3 className="text-xs font-semibold tracking-wider text-[var(--color-accent-primary-hover)] uppercase">
                  {group.label}
                </h3>
                <span className="text-xs text-[var(--color-text-muted)]">{group.items.length}</span>
              </div>

              <ul className="space-y-1.5" aria-label={`${group.label} meals for ${todayLabel}`}>
                {group.items.map((entry) => {
                  if (entry.recipeId) {
                    const recipe = recipeById.get(entry.recipeId);
                    const href = entry.servings
                      ? `${buildRecipeDetailsPath(entry.recipeId)}?servings=${entry.servings}`
                      : buildRecipeDetailsPath(entry.recipeId);

                    return (
                      <li
                        key={entry.entryId}
                        className="flex items-baseline justify-between gap-2 text-sm"
                      >
                        {recipe ? (
                          <Link
                            to={href}
                            className="min-w-0 truncate font-medium text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                          >
                            {recipe.name}
                          </Link>
                        ) : !isCatalogueReady ? (
                          <span className="min-w-0 truncate text-xs text-[var(--color-text-muted)]">
                            Loading recipe…
                          </span>
                        ) : (
                          <span className="min-w-0 truncate text-xs font-medium text-[var(--color-text-muted)]">
                            Recipe Unavailable
                          </span>
                        )}

                        {entry.servings !== null && (
                          <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                            {entry.servings} srv
                          </span>
                        )}
                      </li>
                    );
                  }

                  const customMeal = entry.customMealId
                    ? customMealsById.get(entry.customMealId)
                    : undefined;

                  return (
                    <li
                      key={entry.entryId}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Utensils
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-[var(--color-text-primary)]">
                          {customMeal?.name ?? 'Custom Meal'}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {entry.servings !== null && (
                          <span className="text-xs text-[var(--color-text-muted)]">
                            {entry.servings} srv
                          </span>
                        )}
                        <Badge tone="neutral">Custom</Badge>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Surface>
          ))}
        </div>
      )}
    </PageSection>
  );
}
