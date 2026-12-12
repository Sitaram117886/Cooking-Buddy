import { useMemo, useState } from 'react';
import { CalendarDays, Trash2, UtensilsCrossed } from 'lucide-react';
import { ErrorState, PageHeader, PageSkeleton } from '@/components/common';
import { Button, ConfirmDialog, Container } from '@/components/ui';
import type { MealPlanDay, MealSlot } from '@/database';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDiscoveryContext } from '@/hooks/useDiscoveryContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  getCurrentLocalWeekday,
  getCurrentWeekDateEntries,
  ORDERED_MEAL_SLOTS,
} from '@/services/meal-planner';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import { AddMealPanel, CustomMealsManagerPanel, MealSlotSection, WeekdayTabs } from './components';
import { makeDaySlotKey, useMealPlanner } from './hooks/useMealPlanner';

/**
 * Weekly Meal Planner page (`/meal-planner`) (Blueprint §5.6, §9, §12.1, §13.2; S9-D1, S9-UI-1):
 * - Fixed Monday–Sunday planner; auto-selects current device-local weekday on open without clearing data.
 * - Displays both selected weekday and actual device-local calendar date in the current Mon–Sun week.
 * - Four optional slots (Breakfast, Lunch, Evening Snacks, Dinner), multiple entries per slot,
 *   independent servings (1–100), Move Up/Down atomic reordering, reusable custom meals,
 *   and Clear Planner with 30-day Undo recovery.
 */
export function MealPlannerPage() {
  useDocumentTitle('Meal Planner');

  const [weekReferenceDate] = useState<Date>(() => new Date());
  const weekEntries = useMemo(
    () => getCurrentWeekDateEntries(weekReferenceDate),
    [weekReferenceDate],
  );
  const [selectedDay, setSelectedDay] = useState<MealPlanDay>(() =>
    getCurrentLocalWeekday(weekReferenceDate),
  );

  const planner = useMealPlanner();
  const catalogue = useCatalogue();
  const { allergies } = useDiscoveryContext();

  const [addSlotTarget, setAddSlotTarget] = useState<MealSlot | null>(null);
  const [isCustomMealsOpen, setIsCustomMealsOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const recipeById = useMemo<ReadonlyMap<string, CatalogueRecipeSummary>>(() => {
    if (!catalogue.bundle) return new Map();
    return new Map(catalogue.bundle.searchIndex.recipes.map((r) => [r.recipeId, r]));
  }, [catalogue.bundle]);

  const allergenNameMap = useMemo(() => {
    if (!catalogue.bundle) return undefined;
    return new Map(catalogue.bundle.allergens.allergens.map((a) => [a.allergenId, a.displayName]));
  }, [catalogue.bundle]);

  const selectedDayMeta = weekEntries.find((item) => item.day === selectedDay) ?? weekEntries[0]!;

  const activeAddSlotEntries = useMemo(() => {
    if (!addSlotTarget) return [];
    return planner.entriesByDayAndSlot.get(makeDaySlotKey(selectedDay, addSlotTarget)) ?? [];
  }, [addSlotTarget, planner.entriesByDayAndSlot, selectedDay]);

  const existingRecipeIdsInSlot = useMemo(
    () =>
      new Set(
        activeAddSlotEntries.map((e) => e.recipeId).filter((id): id is string => id !== null),
      ),
    [activeAddSlotEntries],
  );

  const existingCustomMealIdsInSlot = useMemo(
    () =>
      new Set(
        activeAddSlotEntries.map((e) => e.customMealId).filter((id): id is string => id !== null),
      ),
    [activeAddSlotEntries],
  );

  const handleConfirmClearPlanner = async () => {
    setIsClearing(true);
    try {
      await planner.clearPlanner();
      setIsClearDialogOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  if (planner.isLoading) {
    return <PageSkeleton />;
  }

  if (planner.loadError) {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load Meal Planner"
          message={planner.loadError.message}
          onRetry={() => {
            void planner.refresh();
          }}
        />
      </Container>
    );
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Weekly Planner"
        title="Meal Planner"
        description="Plan Breakfast, Lunch, Evening Snacks, and Dinner across Monday–Sunday. Meals stay saved locally until you edit or clear them."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsCustomMealsOpen(true)}
              className="gap-1.5"
            >
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              <span>Custom Meals ({planner.customMeals.length})</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={planner.totalEntryCount === 0}
              onClick={() => setIsClearDialogOpen(true)}
              className="gap-1.5 border border-[var(--color-border-subtle)] text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)] disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear Planner</span>
            </Button>
          </div>
        }
      />

      <Container className="space-y-6 pt-6 sm:pt-8">
        {/* Fixed Monday–Sunday selector with local dates (S9-UI-1) */}
        <WeekdayTabs
          weekEntries={weekEntries}
          selectedDay={selectedDay}
          countByDay={planner.countByDay}
          onSelectDay={setSelectedDay}
        />

        {/* Selected day + actual local calendar date header (S9-UI-1) */}
        <div
          id={`meal-planner-panel-${selectedDay}`}
          role="tabpanel"
          aria-labelledby={`meal-planner-tab-${selectedDay}`}
          tabIndex={0}
          className="space-y-5 focus:outline-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <CalendarDays
                className="h-5 w-5 shrink-0 text-[var(--color-accent-primary)]"
                aria-hidden="true"
              />
              <div>
                <p className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]">
                  {selectedDayMeta.label}
                  {selectedDayMeta.isToday ? ' · Today' : ''}
                </p>
                <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                  {selectedDayMeta.formattedDate}
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--color-text-muted)]">
              {planner.countByDay[selectedDay]}{' '}
              {planner.countByDay[selectedDay] === 1 ? 'meal planned' : 'meals planned'}
            </p>
          </div>

          {/* Vertically stacked 4 approved meal slots */}
          <div className="space-y-4">
            {ORDERED_MEAL_SLOTS.map((slot) => (
              <MealSlotSection
                key={slot}
                day={selectedDay}
                mealSlot={slot}
                entries={planner.entriesByDayAndSlot.get(makeDaySlotKey(selectedDay, slot)) ?? []}
                recipeById={recipeById}
                customMealById={planner.customMealById}
                allergies={allergies}
                allergenNameMap={allergenNameMap}
                onOpenAddMeal={setAddSlotTarget}
                onUpdateServings={(entry, nextServings) => {
                  void planner.updateEntryServings(entry, nextServings);
                }}
                onMoveEntry={(entryId, direction) => {
                  void planner.moveEntryWithinSlot(selectedDay, slot, entryId, direction);
                }}
                onRemoveEntry={(entry, label) => {
                  void planner.removeEntry(entry, label);
                }}
              />
            ))}
          </div>
        </div>
      </Container>

      <AddMealPanel
        isOpen={addSlotTarget !== null}
        onClose={() => setAddSlotTarget(null)}
        day={selectedDay}
        mealSlot={addSlotTarget ?? 'breakfast'}
        defaultServings={planner.defaultServings}
        engine={catalogue.engine}
        existingRecipeIdsInSlot={existingRecipeIdsInSlot}
        existingCustomMealIdsInSlot={existingCustomMealIdsInSlot}
        customMeals={planner.customMeals}
        onAddRecipes={planner.addRecipesToSlot}
        onAddCustomMeal={planner.addCustomMealToSlot}
        onCreateCustomMeal={planner.createCustomMeal}
      />

      <CustomMealsManagerPanel
        isOpen={isCustomMealsOpen}
        onClose={() => setIsCustomMealsOpen(false)}
        customMeals={planner.customMeals}
        onCreate={planner.createCustomMeal}
        onUpdate={planner.updateCustomMeal}
        onDelete={planner.deleteCustomMeal}
      />

      <ConfirmDialog
        isOpen={isClearDialogOpen}
        onClose={() => setIsClearDialogOpen(false)}
        onConfirm={handleConfirmClearPlanner}
        isConfirming={isClearing}
        tone="destructive"
        title="Clear entire Meal Planner?"
        description="This removes all planned meals across Monday–Sunday and keeps them recoverable for 30 days in Recently Deleted (or immediately via Undo). Your saved Custom Meal definitions and weekday layout remain intact."
        confirmLabel="Clear Planner"
      />
    </div>
  );
}

export default MealPlannerPage;
