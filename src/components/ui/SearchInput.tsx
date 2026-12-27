import { forwardRef, useId, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import { cn } from '@/utils/cn';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  onClear?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  variant?: 'global' | 'compact';
  label?: string;
  showLabel?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  ariaExpanded?: boolean;
  ariaControls?: string;
  ariaActiveDescendant?: string;
  ariaAutocomplete?: 'none' | 'inline' | 'list' | 'both';
  /** Opt-in mobile-only (<640px) focus scroll positioning near top of screen/overlay. */
  mobileFocusScroll?: boolean;
}

/**
 * Approved Global and Compact search input variants (Blueprint §4.1).
 * Purely presentational — search execution and suggestion logic belong to Stage 4.
 */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  {
    value,
    onChange,
    onSubmit,
    onClear,
    onFocus,
    onBlur,
    variant = 'global',
    label = 'Search recipes',
    showLabel = false,
    placeholder = 'Search by recipe name, ingredient, or cuisine…',
    disabled = false,
    className,
    id,
    ariaExpanded,
    ariaControls,
    ariaActiveDescendant,
    ariaAutocomplete,
    mobileFocusScroll = false,
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const formRef = useRef<HTMLFormElement>(null);
  const mobileFocus = useMobileSearchFocus({
    containerRef: formRef,
    enabled: mobileFocusScroll,
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit?.(value);
  };

  const handleClear = (focusInput = false) => {
    onChange('');
    onClear?.();
    if (focusInput && typeof document !== 'undefined') {
      document.getElementById(inputId)?.focus();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && value.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      handleClear(false);
    }
  };

  const isGlobal = variant === 'global';
  const isCombobox = ariaExpanded !== undefined || ariaAutocomplete !== undefined;

  return (
    <form
      ref={formRef}
      role="search"
      autoComplete="off"
      onSubmit={handleSubmit}
      className={cn('w-full', className)}
    >
      <label
        htmlFor={inputId}
        className={cn(
          showLabel
            ? 'mb-1.5 block text-sm font-medium text-[var(--color-text-primary)]'
            : 'sr-only',
        )}
      >
        {label}
      </label>

      <div
        className={cn(
          'cb-glass-surface relative flex items-center border transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] focus-within:border-[var(--color-accent-primary)] focus-within:bg-[var(--cb-glass-bg-strong)] focus-within:ring-2 focus-within:ring-[var(--color-accent-primary)]/20',
          isGlobal
            ? 'min-h-12 rounded-[var(--radius-pill)] px-4'
            : 'min-h-11 rounded-[var(--radius-md)] px-3',
          disabled && 'opacity-60',
        )}
      >
        <Search
          className={cn(
            'shrink-0 text-[var(--color-text-muted)]',
            isGlobal ? 'mr-3 h-5 w-5' : 'mr-2 h-4 w-4',
          )}
          aria-hidden="true"
        />

        <input
          ref={ref}
          id={inputId}
          type="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          role={isCombobox ? 'combobox' : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (mobileFocusScroll) {
              mobileFocus.handleFocus();
            }
            onFocus?.();
          }}
          onBlur={() => {
            if (mobileFocusScroll) {
              mobileFocus.handleBlur();
            }
            onBlur?.();
          }}
          placeholder={placeholder}
          disabled={disabled}
          aria-expanded={isCombobox ? ariaExpanded : undefined}
          aria-controls={isCombobox ? ariaControls : undefined}
          aria-activedescendant={isCombobox ? ariaActiveDescendant : undefined}
          aria-autocomplete={isCombobox ? ariaAutocomplete : undefined}
          className={cn(
            'w-full min-w-0 bg-transparent text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none',
            isGlobal ? 'py-2.5 text-base' : 'py-2 text-sm',
            '[&::-webkit-search-cancel-button]:hidden',
          )}
        />

        {value.length > 0 && !disabled && (
          <button
            type="button"
            onClick={() => handleClear(true)}
            aria-label="Clear search"
            className="ml-1 inline-flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
});
