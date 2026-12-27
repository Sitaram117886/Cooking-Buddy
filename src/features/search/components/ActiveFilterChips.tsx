import { X } from 'lucide-react';
import { Button } from '@/components/ui';
import { getFeaturedCollectionById } from '@/services/explore';
import { TIME_BUCKET_LABELS, hasActiveFilters, type DiscoveryFilterState } from '@/services/search';
import { cn } from '@/utils/cn';

export interface ActiveFilterChipsProps {
  filters: DiscoveryFilterState;
  onRemoveCuisineGroup: (group: DiscoveryFilterState['cuisineGroups'][number]) => void;
  onRemoveCuisine: (cuisine: string) => void;
  onRemoveTimeBucket: (bucket: DiscoveryFilterState['timeBuckets'][number]) => void;
  onRemoveDifficulty: (difficulty: DiscoveryFilterState['difficulties'][number]) => void;
  onRemoveCourse: (course: string) => void;
  onRemoveCollection: () => void;
  onClearAll: () => void;
  className?: string;
}

interface ChipDescriptor {
  readonly key: string;
  readonly category: string;
  readonly label: string;
  readonly onRemove: () => void;
}

/**
 * Displays removable active filter chips and a Clear All control (Blueprint §5.2, S4-D4).
 */
export function ActiveFilterChips({
  filters,
  onRemoveCuisineGroup,
  onRemoveCuisine,
  onRemoveTimeBucket,
  onRemoveDifficulty,
  onRemoveCourse,
  onRemoveCollection,
  onClearAll,
  className,
}: ActiveFilterChipsProps) {
  if (!hasActiveFilters(filters)) {
    return null;
  }

  const chips: ChipDescriptor[] = [];

  if (filters.collectionId) {
    const col = getFeaturedCollectionById(filters.collectionId);
    if (col) {
      chips.push({
        key: `collection-${col.id}`,
        category: 'Collection',
        label: col.title,
        onRemove: onRemoveCollection,
      });
    }
  }

  for (const group of filters.cuisineGroups) {
    chips.push({
      key: `group-${group}`,
      category: 'Cuisine group',
      label: group,
      onRemove: () => onRemoveCuisineGroup(group),
    });
  }

  for (const cuisine of filters.cuisines) {
    chips.push({
      key: `cuisine-${cuisine}`,
      category: 'Cuisine',
      label: cuisine,
      onRemove: () => onRemoveCuisine(cuisine),
    });
  }

  for (const time of filters.timeBuckets) {
    chips.push({
      key: `time-${time}`,
      category: 'Time',
      label: TIME_BUCKET_LABELS[time],
      onRemove: () => onRemoveTimeBucket(time),
    });
  }

  for (const diff of filters.difficulties) {
    chips.push({
      key: `diff-${diff}`,
      category: 'Difficulty',
      label: diff,
      onRemove: () => onRemoveDifficulty(diff),
    });
  }

  for (const course of filters.courses) {
    chips.push({
      key: `course-${course}`,
      category: 'Course',
      label: course,
      onRemove: () => onRemoveCourse(course),
    });
  }

  return (
    <div
      aria-label="Active filters"
      className={cn('flex flex-wrap items-center gap-2 max-sm:gap-1.5', className)}
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary-soft)] py-1 pr-1 pl-3 text-xs font-medium text-[var(--color-accent-primary-hover)] max-sm:min-h-7 max-sm:max-w-full max-sm:gap-1 max-sm:py-0.5 max-sm:pr-0.5 max-sm:pl-2.5 max-sm:text-[11px] max-sm:leading-tight"
        >
          <span className="min-w-0 max-sm:truncate">
            <span className="sr-only">{chip.category}: </span>
            {chip.label}
          </span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Remove ${chip.category} filter ${chip.label}`}
            className="inline-flex min-h-7 min-w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] transition-colors hover:bg-black/10 max-sm:min-h-6 max-sm:min-w-6"
          >
            <X className="h-3.5 w-3.5 max-sm:h-3 max-sm:w-3" aria-hidden="true" />
          </button>
        </span>
      ))}

      <Button
        variant="ghost"
        size="sm"
        onClick={onClearAll}
        className="max-sm:min-h-7 max-sm:px-2 max-sm:py-1 max-sm:text-xs"
      >
        Clear All
      </Button>
    </div>
  );
}
