import { useMemo, useRef, useState } from 'react';
import { Button, Dialog, SearchInput } from '@/components/ui';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import { EMPTY_DISCOVERY_FILTERS, type DiscoverySearchEngine } from '@/services/search';
import type { CatalogueRecipeSummary } from '@/types/catalogue';

export interface RecipePickerDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description: string;
  readonly engine: DiscoverySearchEngine | null;
  readonly onSelectRecipe: (recipe: CatalogueRecipeSummary) => void;
}

const MAX_PICKER_RESULTS = 25;

/**
 * Reusable local recipe picker modal for top-level My Cookbook actions
 * (Add Note in Notes tab [S8-D5] and Rate a Recipe in Ratings tab [S8-D3]).
 */
export function RecipePickerDialog({
  isOpen,
  onClose,
  title,
  description,
  engine,
  onSelectRecipe,
}: RecipePickerDialogProps) {
  const [query, setQuery] = useState('');
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const mobileFocus = useMobileSearchFocus({
    containerRef: searchWrapperRef,
    isSuggestionsOpen: isOpen,
  });

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (!isOpen) {
      setQuery('');
    }
  }

  const results = useMemo<readonly CatalogueRecipeSummary[]>(() => {
    if (!engine) return [];
    const trimmed = query.trim();
    if (!trimmed) {
      return engine.recipes.slice(0, MAX_PICKER_RESULTS);
    }
    return engine
      .search({ ...EMPTY_DISCOVERY_FILTERS, query: trimmed })
      .recipes.slice(0, MAX_PICKER_RESULTS);
  }, [engine, query]);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={description}
      size="md"
      footer={
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <div className="space-y-4">
        <div ref={searchWrapperRef}>
          <SearchInput
            value={query}
            onChange={setQuery}
            onFocus={mobileFocus.handleFocus}
            onBlur={mobileFocus.handleBlur}
            label="Search recipes"
            placeholder="Search by recipe name, ingredient, or cuisine…"
          />
        </div>

        {!engine ? (
          <p className="text-sm text-[var(--color-text-secondary)]">Recipe catalogue is loading…</p>
        ) : results.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
            No recipes matched &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          <ul
            style={
              mobileFocus.suggestionMaxHeight !== undefined
                ? { maxHeight: `${mobileFocus.suggestionMaxHeight}px` }
                : undefined
            }
            className="max-h-72 space-y-2 overflow-y-auto overscroll-contain pr-1"
            aria-label="Choose a recipe"
          >
            {results.map((recipe) => (
              <li key={recipe.recipeId}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectRecipe(recipe);
                    onClose();
                  }}
                  className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--cb-cream-100)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[var(--color-text-primary)]">
                      {recipe.name}
                    </span>
                    <span className="block truncate text-xs text-[var(--color-text-secondary)]">
                      {recipe.cuisineDisplay} · {recipe.difficulty}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-[var(--color-accent-primary)]">
                    Select
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
