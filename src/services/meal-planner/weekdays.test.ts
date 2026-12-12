import { describe, expect, it } from 'vitest';
import {
  formatLocalDisplayDate,
  getCurrentLocalWeekday,
  getCurrentWeekDateEntries,
  getLocalDateForWeekday,
  getMondayOfCurrentLocalWeek,
  ORDERED_MEAL_SLOTS,
  ORDERED_WEEKDAYS,
} from './weekdays';

describe('Meal Planner local weekday and date calculations (S9-UI-1)', () => {
  it('computes fixed Monday–Sunday week dates across month, year, and leap-year boundaries in local time', () => {
    expect(ORDERED_WEEKDAYS).toEqual([
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ]);
    expect(ORDERED_MEAL_SLOTS).toEqual(['breakfast', 'lunch', 'evening_snacks', 'dinner']);

    // Saturday 12 Dec 2026 -> week is Mon 7 Dec .. Sun 13 Dec 2026
    const satDec12 = new Date(2026, 11, 12, 23, 45, 0);
    expect(getCurrentLocalWeekday(satDec12)).toBe('saturday');
    const mon = getMondayOfCurrentLocalWeek(satDec12);
    expect(mon.getFullYear()).toBe(2026);
    expect(mon.getMonth()).toBe(11);
    expect(mon.getDate()).toBe(7);

    expect(formatLocalDisplayDate(getLocalDateForWeekday('monday', satDec12))).toBe(
      '7 December 2026',
    );
    expect(formatLocalDisplayDate(getLocalDateForWeekday('saturday', satDec12))).toBe(
      '12 December 2026',
    );
    expect(formatLocalDisplayDate(getLocalDateForWeekday('sunday', satDec12))).toBe(
      '13 December 2026',
    );

    // Sunday boundary: Sunday 1 Jan 2027? Wait: Jan 3 2027 is Sunday -> Monday is 28 Dec 2026 (crosses year boundary!)
    const sunJan3 = new Date(2027, 0, 3, 0, 15, 0);
    expect(getCurrentLocalWeekday(sunJan3)).toBe('sunday');
    const entries = getCurrentWeekDateEntries(sunJan3);
    expect(entries).toHaveLength(7);
    expect(entries[0]?.formattedDate).toBe('28 December 2026');
    expect(entries[6]?.formattedDate).toBe('3 January 2027');
    expect(entries[6]?.isToday).toBe(true);
    expect(entries.filter((e) => e.isToday)).toHaveLength(1);

    // Leap year boundary: Thursday 29 Feb 2024 -> Monday 26 Feb, Friday 1 Mar
    const leapDay = new Date(2024, 1, 29, 12, 0, 0);
    expect(getCurrentLocalWeekday(leapDay)).toBe('thursday');
    expect(formatLocalDisplayDate(getLocalDateForWeekday('monday', leapDay))).toBe(
      '26 February 2024',
    );
    expect(formatLocalDisplayDate(getLocalDateForWeekday('friday', leapDay))).toBe('1 March 2024');
  });
});
