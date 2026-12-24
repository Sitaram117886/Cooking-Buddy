import { useId } from 'react';
import { APPROVED_SORT_OPTIONS, type SortOption } from '@/services/search';
import { cn } from '@/utils/cn';

export interface SortSelectProps {
  value: SortOption;
  onChange: (sort: SortOption) => void;
  className?: string;
}

/**
 * Approved 3-option sort selector (Blueprint §5.2 + Decision D06):
 * Most Relevant, Quickest to Cook, and A-Z only.
 */
export function SortSelect({ value, onChange, className }: SortSelectProps) {
  const selectId = useId();

  return (
    <div className={cn('inline-flex items-center gap-2 max-sm:gap-1.5', className)}>
      <label
        htmlFor={selectId}
        className="text-sm font-medium whitespace-nowrap text-[var(--color-text-secondary)] max-sm:text-xs"
      >
        Sort by
      </label>
      <select
        id={selectId}
        value={value}
        onChange={(event) => onChange(event.target.value as SortOption)}
        className="min-h-11 cursor-pointer rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-accent-primary)] max-sm:min-h-9 max-sm:px-2.5 max-sm:py-1.5 max-sm:text-xs"
      >
        {APPROVED_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
