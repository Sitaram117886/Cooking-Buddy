import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { MealPlanDay } from '@/database';
import { ORDERED_WEEKDAYS, type LocalWeekdayDateEntry } from '@/services/meal-planner';

export interface WeekdayTabsProps {
  readonly weekEntries: readonly LocalWeekdayDateEntry[];
  readonly selectedDay: MealPlanDay;
  readonly countByDay: Readonly<Record<MealPlanDay, number>>;
  readonly onSelectDay: (day: MealPlanDay) => void;
}

/**
 * Fixed Monday–Sunday weekday selector with local calendar dates (Blueprint §5.6; S9-UI-1).
 * Horizontally scrollable on mobile; WAI-ARIA tablist with roving ArrowLeft/ArrowRight/Home/End keys.
 */
export function WeekdayTabs({
  weekEntries,
  selectedDay,
  countByDay,
  onSelectDay,
}: WeekdayTabsProps) {
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Partial<Record<MealPlanDay, HTMLButtonElement | null>>>({});
  const hasMountedRef = useRef(false);

  // UX-D4: On mobile horizontal overflow, scroll the selected day into view only as much
  // as necessary (do not force-centre), preserving surrounding weekdays and zero vertical jump.
  useEffect(() => {
    const container = tablistRef.current;
    const activeTab = buttonRefs.current[selectedDay];
    if (!container || !activeTab) {
      hasMountedRef.current = true;
      return;
    }

    if (container.scrollWidth > container.clientWidth) {
      const edgePad = 8;
      const tabLeft = activeTab.offsetLeft;
      const tabRight = tabLeft + activeTab.offsetWidth;
      const viewLeft = container.scrollLeft;
      const viewRight = viewLeft + container.clientWidth;

      let targetLeft: number | null = null;
      if (tabLeft < viewLeft + edgePad) {
        targetLeft = Math.max(0, tabLeft - edgePad);
      } else if (tabRight > viewRight - edgePad) {
        targetLeft = Math.min(
          container.scrollWidth - container.clientWidth,
          tabRight - container.clientWidth + edgePad,
        );
      }

      if (targetLeft !== null && Math.abs(targetLeft - viewLeft) > 1) {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior =
          !hasMountedRef.current || prefersReducedMotion ? 'auto' : 'smooth';

        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ left: targetLeft, behavior });
        } else {
          container.scrollLeft = targetLeft;
        }
      }
    }

    hasMountedRef.current = true;
  }, [selectedDay]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % ORDERED_WEEKDAYS.length;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + ORDERED_WEEKDAYS.length) % ORDERED_WEEKDAYS.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = ORDERED_WEEKDAYS.length - 1;
    }
    if (targetIndex === null) return;
    event.preventDefault();
    const targetDay = ORDERED_WEEKDAYS[targetIndex];
    if (!targetDay) return;
    onSelectDay(targetDay);
    buttonRefs.current[targetDay]?.focus();
  };

  return (
    <div
      ref={tablistRef}
      role="tablist"
      aria-label="Days of the week"
      className="relative flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0"
    >
      {weekEntries.map((item, index) => {
        const isSelected = item.day === selectedDay;
        const count = countByDay[item.day];
        return (
          <button
            key={item.day}
            ref={(el) => {
              buttonRefs.current[item.day] = el;
            }}
            id={`meal-planner-tab-${item.day}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={`meal-planner-panel-${item.day}`}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelectDay(item.day)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`flex min-h-14 min-w-[5.25rem] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] border px-2.5 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)] sm:min-w-0 ${
              isSelected
                ? 'border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)] text-[var(--color-text-on-accent)] shadow-[var(--shadow-subtle)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)] hover:bg-[var(--cb-cream-100)]'
            }`}
          >
            <span className="flex items-center gap-1 text-xs font-semibold sm:text-sm">
              <span>{item.shortLabel}</span>
              {item.isToday && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    isSelected
                      ? 'bg-black/20 text-[var(--color-text-on-accent)]'
                      : 'bg-[var(--cb-terracotta-100)] text-[var(--color-accent-primary)]'
                  }`}
                >
                  Today
                </span>
              )}
            </span>
            <span
              className={`text-[11px] ${
                isSelected ? 'text-white/90' : 'text-[var(--color-text-muted)]'
              }`}
            >
              {item.shortDate}
            </span>
            {count > 0 && (
              <span
                className={`mt-0.5 rounded-full px-1.5 text-[10px] font-semibold ${
                  isSelected
                    ? 'bg-black/20 text-[var(--color-text-on-accent)]'
                    : 'bg-[var(--cb-beige-200)] text-[var(--color-text-secondary)]'
                }`}
              >
                {count} {count === 1 ? 'meal' : 'meals'}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
