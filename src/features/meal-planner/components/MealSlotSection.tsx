import { Plus } from 'lucide-react';
import { Button, Surface } from '@/components/ui';
import type {
  AllergyPreferenceRecord,
  CustomMealRecord,
  MealPlanDay,
  MealPlanEntryRecord,
  MealSlot,
} from '@/database';
import { MEAL_SLOT_LABELS } from '@/services/meal-planner';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import { MealPlanEntryRow } from './MealPlanEntryRow';

export interface MealSlotSectionProps {
  readonly day: MealPlanDay;
  readonly mealSlot: MealSlot;
  readonly entries: readonly MealPlanEntryRecord[];
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly customMealById: ReadonlyMap<string, CustomMealRecord>;
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly allergenNameMap: ReadonlyMap<string, string> | undefined;
  readonly onOpenAddMeal: (slot: MealSlot) => void;
  readonly onUpdateServings: (entry: MealPlanEntryRecord, nextServings: number) => void;
  readonly onMoveEntry: (entryId: string, direction: 'up' | 'down') => void;
  readonly onRemoveEntry: (entry: MealPlanEntryRecord, label: string) => void;
}

/**
 * Single meal slot card (Breakfast, Lunch, Evening Snacks, Dinner) (Blueprint §5.6).
 * Empty state displays exact copy "Nothing planned yet" and an Add Meal trigger.
 */
export function MealSlotSection({
  day,
  mealSlot,
  entries,
  recipeById,
  customMealById,
  allergies,
  allergenNameMap,
  onOpenAddMeal,
  onUpdateServings,
  onMoveEntry,
  onRemoveEntry,
}: MealSlotSectionProps) {
  const slotLabel = MEAL_SLOT_LABELS[mealSlot];

  return (
    <section
      aria-labelledby={`slot-heading-${day}-${mealSlot}`}
      data-testid={`meal-slot-${mealSlot}`}
    >
      <Surface variant="elevated" padding="md" radius="lg" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <h2
              id={`slot-heading-${day}-${mealSlot}`}
              className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text-primary)]"
            >
              {slotLabel}
            </h2>
            {entries.length > 0 && (
              <span className="rounded-full bg-[var(--cb-beige-200)] px-2 py-0.5 text-xs font-medium text-[var(--color-text-secondary)]">
                {entries.length}
              </span>
            )}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Add meal to ${slotLabel}`}
            onClick={() => onOpenAddMeal(mealSlot)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Meal</span>
          </Button>
        </div>

        {entries.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--cb-cream-100)]/60 px-4 py-4">
            <p className="text-sm text-[var(--color-text-secondary)]">Nothing planned yet</p>
          </div>
        ) : (
          <ul className="space-y-2.5" aria-label={`${slotLabel} planned meals`}>
            {entries.map((entry, idx) => (
              <MealPlanEntryRow
                key={entry.entryId}
                entry={entry}
                index={idx}
                totalInSlot={entries.length}
                recipe={entry.recipeId ? recipeById.get(entry.recipeId) : undefined}
                customMeal={entry.customMealId ? customMealById.get(entry.customMealId) : undefined}
                allergies={allergies}
                allergenNameMap={allergenNameMap}
                onUpdateServings={onUpdateServings}
                onMoveUp={() => onMoveEntry(entry.entryId, 'up')}
                onMoveDown={() => onMoveEntry(entry.entryId, 'down')}
                onRemove={onRemoveEntry}
              />
            ))}
          </ul>
        )}
      </Surface>
    </section>
  );
}
