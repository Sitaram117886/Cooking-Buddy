import type { MealPlanDay, MealSlot } from '@/database';

export const ORDERED_WEEKDAYS: readonly MealPlanDay[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export const ORDERED_MEAL_SLOTS: readonly MealSlot[] = [
  'breakfast',
  'lunch',
  'evening_snacks',
  'dinner',
] as const;

export const WEEKDAY_LABELS: Readonly<Record<MealPlanDay, string>> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export const WEEKDAY_SHORT_LABELS: Readonly<Record<MealPlanDay, string>> = {
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
  sunday: 'Sun',
};

export const MEAL_SLOT_LABELS: Readonly<Record<MealSlot, string>> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  evening_snacks: 'Evening Snacks',
  dinner: 'Dinner',
};

const JS_DAY_TO_MEAL_PLAN_DAY: readonly MealPlanDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export interface LocalWeekdayDateEntry {
  readonly day: MealPlanDay;
  readonly label: string;
  readonly shortLabel: string;
  readonly date: Date;
  readonly formattedDate: string;
  readonly shortDate: string;
  readonly isToday: boolean;
}

/**
 * Returns the device-local weekday using local Date methods (never UTC-shifted; S9-UI-1).
 */
export function getCurrentLocalWeekday(referenceDate: Date = new Date()): MealPlanDay {
  return JS_DAY_TO_MEAL_PLAN_DAY[referenceDate.getDay()] ?? 'monday';
}

/**
 * Computes local midnight for the Monday of the current Monday–Sunday week (S9-UI-1).
 * Uses strictly local year/month/day arithmetic so month, year, leap-year, and timezone
 * boundaries never drift due to UTC conversion.
 */
export function getMondayOfCurrentLocalWeek(referenceDate: Date = new Date()): Date {
  const offsetFromMonday = (referenceDate.getDay() + 6) % 7;
  return new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - offsetFromMonday,
  );
}

/**
 * Computes the actual device-local calendar Date corresponding to a weekday
 * within the current Monday–Sunday week (display-only per S9-UI-1).
 */
export function getLocalDateForWeekday(
  weekday: MealPlanDay,
  referenceDate: Date = new Date(),
): Date {
  const monday = getMondayOfCurrentLocalWeek(referenceDate);
  const index = ORDERED_WEEKDAYS.indexOf(weekday);
  const offset = index >= 0 ? index : 0;
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset);
}

export function formatLocalDisplayDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatLocalShortDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/**
 * Builds the fixed Monday–Sunday weekday strip with actual device-local calendar dates (S9-UI-1).
 */
export function getCurrentWeekDateEntries(
  referenceDate: Date = new Date(),
): readonly LocalWeekdayDateEntry[] {
  const today = getCurrentLocalWeekday(referenceDate);
  return ORDERED_WEEKDAYS.map((day) => {
    const date = getLocalDateForWeekday(day, referenceDate);
    return {
      day,
      label: WEEKDAY_LABELS[day],
      shortLabel: WEEKDAY_SHORT_LABELS[day],
      date,
      formattedDate: formatLocalDisplayDate(date),
      shortDate: formatLocalShortDate(date),
      isToday: day === today,
    };
  });
}
