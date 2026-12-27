import { useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import type { RecipeDifficulty } from '@/components/recipe';
import type { DiscoveryFilterFacets, DiscoveryFilterState } from '@/services/search';
import type { CuisineGroup, QuickEasyBucket } from '@/types/catalogue';
import { cn } from '@/utils/cn';

export interface FilterControlsProps {
  facets: DiscoveryFilterFacets;
  filters: DiscoveryFilterState;
  onToggleCuisineGroup: (group: CuisineGroup) => void;
  onToggleCuisine: (cuisine: string) => void;
  onToggleTimeBucket: (bucket: QuickEasyBucket) => void;
  onToggleDifficulty: (difficulty: RecipeDifficulty) => void;
  onToggleCourse: (course: string) => void;
  onClearAll: () => void;
  /** Explicit D04/S4-D5 action — never silently filters search results. */
  showMyPreferencesAction?: boolean;
  onApplyMyPreferences?: () => void;
  className?: string;
}

const INITIAL_VISIBLE_CUISINES = 10;

/**
 * Multi-select Search filter controls covering the exact 5 approved categories (S4-D4):
 * Cuisine Group, Specific Cuisine, Cooking Time, Difficulty, and Course (excluding diet-like labels).
 * Dietary filters (D07) and spice-level filters (D04) are strictly excluded.
 */
export function FilterControls({
  facets,
  filters,
  onToggleCuisineGroup,
  onToggleCuisine,
  onToggleTimeBucket,
  onToggleDifficulty,
  onToggleCourse,
  onClearAll,
  showMyPreferencesAction = false,
  onApplyMyPreferences,
  className,
}: FilterControlsProps) {
  const [cuisineFilterText, setCuisineFilterText] = useState('');
  const [showAllCuisines, setShowAllCuisines] = useState(false);
  const cuisineSearchRef = useRef<HTMLInputElement>(null);
  const cuisineMobileFocus = useMobileSearchFocus({
    containerRef: cuisineSearchRef,
    isSuggestionsOpen: true,
  });

  const visibleCuisines = useMemo(() => {
    const q = cuisineFilterText.trim().toLowerCase();
    const list = q
      ? facets.cuisines.filter((c) => c.label.toLowerCase().includes(q))
      : facets.cuisines;
    if (showAllCuisines || q.length > 0) {
      return list;
    }
    return list.slice(0, INITIAL_VISIBLE_CUISINES);
  }, [facets.cuisines, cuisineFilterText, showAllCuisines]);

  return (
    <div className={cn('space-y-5', className)}>
      {showMyPreferencesAction && onApplyMyPreferences && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-accent-primary)]/25 bg-[var(--color-accent-primary-soft)]/50 p-3">
          <p className="text-xs text-[var(--color-text-secondary)]">
            Apply your saved cooking preferences as removable filters:
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onApplyMyPreferences}
            leadingIcon={<Sparkles className="h-3.5 w-3.5" />}
            className="mt-2 w-full"
          >
            My preferences
          </Button>
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
          Cuisine Group
        </legend>
        <div className="space-y-1">
          {facets.cuisineGroups.map((opt) => {
            const checked = filters.cuisineGroups.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-sm hover:bg-[var(--cb-beige-200)]/60"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleCuisineGroup(opt.value)}
                    className="h-4 w-4 accent-[var(--color-accent-primary)]"
                  />
                  <span>{opt.label}</span>
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">{opt.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
        <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
          Cooking Time
        </legend>
        <div className="space-y-1">
          {facets.timeBuckets.map((opt) => {
            const checked = filters.timeBuckets.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-sm hover:bg-[var(--cb-beige-200)]/60"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleTimeBucket(opt.value)}
                    className="h-4 w-4 accent-[var(--color-accent-primary)]"
                  />
                  <span>{opt.label}</span>
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">{opt.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
        <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
          Difficulty
        </legend>
        <div className="space-y-1">
          {facets.difficulties.map((opt) => {
            const checked = filters.difficulties.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-sm hover:bg-[var(--cb-beige-200)]/60"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleDifficulty(opt.value)}
                    className="h-4 w-4 accent-[var(--color-accent-primary)]"
                  />
                  <span>{opt.label}</span>
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">{opt.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
        <legend className="text-sm font-semibold text-[var(--color-text-primary)]">Course</legend>
        <div className="space-y-1">
          {facets.courses.map((opt) => {
            const checked = filters.courses.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-sm hover:bg-[var(--cb-beige-200)]/60"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleCourse(opt.value)}
                    className="h-4 w-4 accent-[var(--color-accent-primary)]"
                  />
                  <span>{opt.label}</span>
                </span>
                <span className="text-xs text-[var(--color-text-muted)]">{opt.count}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4">
        <legend className="text-sm font-semibold text-[var(--color-text-primary)]">
          Specific Cuisine
        </legend>
        <input
          ref={cuisineSearchRef}
          type="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          aria-label="Filter specific cuisines"
          placeholder="Filter cuisines…"
          value={cuisineFilterText}
          onChange={(e) => setCuisineFilterText(e.target.value)}
          onFocus={cuisineMobileFocus.handleFocus}
          onBlur={cuisineMobileFocus.handleBlur}
          className="cb-glass-surface min-h-10 w-full rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] focus:border-[var(--color-accent-primary)] focus:bg-[var(--cb-glass-bg-strong)] focus:ring-2 focus:ring-[var(--color-accent-primary)]/20 focus:outline-none"
        />
        <div className="space-y-1">
          {visibleCuisines.map((opt) => {
            const checked = filters.cuisines.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-sm hover:bg-[var(--cb-beige-200)]/60"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleCuisine(opt.value)}
                    className="h-4 w-4 shrink-0 accent-[var(--color-accent-primary)]"
                  />
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="shrink-0 text-xs text-[var(--color-text-muted)]">{opt.count}</span>
              </label>
            );
          })}
        </div>
        {cuisineFilterText.trim().length === 0 &&
          facets.cuisines.length > INITIAL_VISIBLE_CUISINES && (
            <button
              type="button"
              onClick={() => setShowAllCuisines((v) => !v)}
              className="min-h-10 cursor-pointer text-xs font-medium text-[var(--color-accent-primary-hover)] underline underline-offset-2 hover:text-[var(--color-accent-primary)]"
            >
              {showAllCuisines
                ? 'Show fewer cuisines'
                : `Show all ${facets.cuisines.length} cuisines`}
            </button>
          )}
      </fieldset>

      <div className="border-t border-[var(--color-border-subtle)] pt-3">
        <Button variant="secondary" size="sm" onClick={onClearAll} className="w-full">
          Clear All Filters
        </Button>
      </div>
    </div>
  );
}
