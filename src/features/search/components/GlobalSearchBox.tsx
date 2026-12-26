import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { ChefHat, Clock, Compass, Utensils } from 'lucide-react';
import { SearchInput } from '@/components/ui';
import { useMobileSearchFocus } from '@/hooks/useMobileSearchFocus';
import type {
  CuisineSuggestion,
  DiscoverySearchEngine,
  GroupedSearchSuggestions,
  IngredientSuggestion,
  RecipeSuggestion,
} from '@/services/search';
import { cn } from '@/utils/cn';
import {
  getRecentSearches,
  recordRecentSearch,
  subscribeRecentSearches,
  type RecentSearchEntry,
} from '@/utils/recentSearchesStorage';

type FlattenedSuggestion =
  | { readonly kind: 'recent'; readonly key: string; readonly item: RecentSearchEntry }
  | { readonly kind: 'recipe'; readonly key: string; readonly item: RecipeSuggestion }
  | { readonly kind: 'ingredient'; readonly key: string; readonly item: IngredientSuggestion }
  | { readonly kind: 'cuisine'; readonly key: string; readonly item: CuisineSuggestion };

export interface GlobalSearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSubmitQuery: (query: string) => void;
  onSelectRecipe: (recipe: RecipeSuggestion) => void;
  onSelectIngredient: (ingredient: IngredientSuggestion) => void;
  onSelectCuisine: (cuisine: CuisineSuggestion) => void;
  /** Called when the user selects an item from the Recent Searches dropdown. */
  onSelectRecentRecipe?: (entry: RecentSearchEntry) => void;
  engine: DiscoverySearchEngine | null;
  variant?: 'global' | 'compact';
  placeholder?: string;
  label?: string;
  className?: string;
}

const EMPTY_SUGGESTIONS: GroupedSearchSuggestions = {
  recipes: [],
  ingredients: [],
  cuisines: [],
};

function formatRecentMeta(entry: RecentSearchEntry): string {
  const parts: string[] = [];
  if (entry.cuisineDisplay) {
    parts.push(entry.cuisineDisplay);
  }
  if (entry.totalTimeMins !== null && entry.totalTimeMins > 0) {
    parts.push(`${entry.totalTimeMins} min`);
  }
  return parts.join(' · ');
}

/**
 * Accessible search box with:
 * - Native Cooking Buddy Recent Searches (up to 4 recently selected recipes) when focused and empty.
 * - Live grouped suggestions (Recipes / Ingredients / Cuisines) once the user types 2+ characters.
 * Wraps Stage 3's SearchInput (Blueprint §5.2, S4-D2).
 */
export function GlobalSearchBox({
  value,
  onChange,
  onSubmitQuery,
  onSelectRecipe,
  onSelectIngredient,
  onSelectCuisine,
  onSelectRecentRecipe,
  engine,
  variant = 'global',
  placeholder = 'Search by recipe name, ingredient (e.g. aloo, paneer), or cuisine…',
  label = 'Search recipes',
  className,
}: GlobalSearchBoxProps) {
  const listboxId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(() =>
    getRecentSearches(),
  );

  useEffect(() => {
    const sync = () => {
      setRecentSearches(getRecentSearches());
    };
    sync();
    return subscribeRecentSearches(sync);
  }, []);

  const isEmptyInput = value.trim().length === 0;
  const showRecentMode =
    isOpen && isEmptyInput && Boolean(onSelectRecentRecipe) && recentSearches.length > 0;

  const suggestions = useMemo(() => {
    if (!engine || value.trim().length < 2) {
      return EMPTY_SUGGESTIONS;
    }
    return engine.getSuggestions(value);
  }, [engine, value]);

  const flatItems = useMemo<FlattenedSuggestion[]>(() => {
    if (showRecentMode) {
      return recentSearches.map((entry) => ({
        kind: 'recent',
        key: `recent-${entry.recipeId}`,
        item: entry,
      }));
    }
    const list: FlattenedSuggestion[] = [];
    for (const r of suggestions.recipes) {
      list.push({ kind: 'recipe', key: `recipe-${r.recipeId}`, item: r });
    }
    for (const ing of suggestions.ingredients) {
      list.push({ kind: 'ingredient', key: `ing-${ing.ingredientId}`, item: ing });
    }
    for (const c of suggestions.cuisines) {
      list.push({ kind: 'cuisine', key: `cuisine-${c.cuisineDisplay}`, item: c });
    }
    return list;
  }, [showRecentMode, recentSearches, suggestions]);

  const showPopover = isOpen && flatItems.length > 0;
  const boundedIndex = activeIndex >= 0 && activeIndex < flatItems.length ? activeIndex : -1;
  const activeOptionId = boundedIndex >= 0 ? `${listboxId}-opt-${boundedIndex}` : undefined;

  const mobileFocus = useMobileSearchFocus({
    containerRef: wrapperRef,
    isSuggestionsOpen: showPopover,
  });

  useEffect(() => {
    if (!showPopover) return;
    const handlePointerDown = (event: PointerEvent | MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [showPopover]);

  const activateSuggestion = (entry: FlattenedSuggestion) => {
    setIsOpen(false);
    setActiveIndex(-1);
    if (entry.kind === 'recent') {
      const updated = recordRecentSearch({
        recipeId: entry.item.recipeId,
        name: entry.item.name,
        cuisineDisplay: entry.item.cuisineDisplay,
        totalTimeMins: entry.item.totalTimeMins,
      });
      setRecentSearches(updated);
      onSelectRecentRecipe?.(entry.item);
    } else if (entry.kind === 'recipe') {
      onSelectRecipe(entry.item);
    } else if (entry.kind === 'ingredient') {
      onSelectIngredient(entry.item);
    } else {
      onSelectCuisine(entry.item);
    }
  };

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!showPopover) {
      return;
    }

    if (event.key === 'Escape') {
      // First Escape closes live suggestions / recent searches without clearing the user's typed query
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= flatItems.length ? 0 : prev + 1));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
      return;
    }

    if (event.key === 'Enter' && boundedIndex >= 0) {
      event.preventDefault();
      event.stopPropagation();
      activateSuggestion(flatItems[boundedIndex]!);
    }
  };

  const handleWrapperBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!wrapperRef.current?.contains(event.relatedTarget as Node | null)) {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const recipeStartIndex = 0;
  const ingredientStartIndex = suggestions.recipes.length;
  const cuisineStartIndex = suggestions.recipes.length + suggestions.ingredients.length;

  return (
    <div
      ref={wrapperRef}
      onKeyDownCapture={handleKeyDownCapture}
      onBlur={handleWrapperBlur}
      className={cn('relative w-full', className)}
    >
      <SearchInput
        variant={variant}
        value={value}
        label={label}
        placeholder={placeholder}
        onChange={(nextValue) => {
          onChange(nextValue);
          const trimmed = nextValue.trim();
          setIsOpen(trimmed.length === 0 || trimmed.length >= 2);
          setActiveIndex(-1);
        }}
        onFocus={() => {
          mobileFocus.handleFocus();
          setRecentSearches(getRecentSearches());
          const trimmed = value.trim();
          if (trimmed.length === 0 || trimmed.length >= 2) {
            setIsOpen(true);
          }
        }}
        onBlur={() => {
          mobileFocus.handleBlur();
        }}
        onClear={() => {
          setIsOpen(false);
          setActiveIndex(-1);
        }}
        onSubmit={(submitted) => {
          setIsOpen(false);
          setActiveIndex(-1);
          onSubmitQuery(submitted);
        }}
        ariaExpanded={showPopover}
        ariaControls={showPopover ? listboxId : undefined}
        ariaActiveDescendant={activeOptionId}
        ariaAutocomplete="list"
      />

      {showPopover && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={showRecentMode ? 'Recent searches' : 'Search suggestions'}
          data-testid={showRecentMode ? 'recent-searches-dropdown' : 'search-suggestions-dropdown'}
          style={
            mobileFocus.suggestionMaxHeight !== undefined
              ? { maxHeight: `${mobileFocus.suggestionMaxHeight}px` }
              : undefined
          }
          className="absolute inset-x-0 top-full z-[var(--z-nav)] mt-2 max-h-96 overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-2 shadow-[var(--shadow-overlay)] max-sm:z-40"
        >
          {showRecentMode ? (
            <div role="group" aria-label="Recent Searches">
              <p className="px-2.5 py-1 text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                Recent Searches
              </p>
              {recentSearches.map((entry, idx) => {
                const isSelected = idx === boundedIndex;
                const metaText = formatRecentMeta(entry);
                return (
                  <button
                    key={entry.recipeId}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-recent-recipe-id={entry.recipeId}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      activateSuggestion({
                        kind: 'recent',
                        key: `recent-${entry.recipeId}`,
                        item: entry,
                      })
                    }
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-sm transition-colors',
                      isSelected
                        ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                        : 'text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Clock
                        className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium">{entry.name}</span>
                    </span>
                    {metaText && (
                      <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                        {metaText}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {suggestions.recipes.length > 0 && (
                <div role="group" aria-label="Recipes" className="pb-1.5">
                  <p className="px-2.5 py-1 text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                    Recipes
                  </p>
                  {suggestions.recipes.map((recipe, idx) => {
                    const optionIndex = recipeStartIndex + idx;
                    const isSelected = optionIndex === boundedIndex;
                    return (
                      <button
                        key={recipe.recipeId}
                        id={`${listboxId}-opt-${optionIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          activateSuggestion({
                            kind: 'recipe',
                            key: `recipe-${recipe.recipeId}`,
                            item: recipe,
                          })
                        }
                        className={cn(
                          'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-sm transition-colors',
                          isSelected
                            ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Utensils
                            className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium">{recipe.name}</span>
                        </span>
                        <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                          {recipe.cuisineDisplay} · {recipe.totalTimeMins} min
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {suggestions.ingredients.length > 0 && (
                <div
                  role="group"
                  aria-label="Ingredients"
                  className="border-t border-[var(--color-border-subtle)] py-1.5"
                >
                  <p className="px-2.5 py-1 text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                    Ingredients
                  </p>
                  {suggestions.ingredients.map((ing, idx) => {
                    const optionIndex = ingredientStartIndex + idx;
                    const isSelected = optionIndex === boundedIndex;
                    return (
                      <button
                        key={ing.ingredientId}
                        id={`${listboxId}-opt-${optionIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          activateSuggestion({
                            kind: 'ingredient',
                            key: `ing-${ing.ingredientId}`,
                            item: ing,
                          })
                        }
                        className={cn(
                          'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-sm transition-colors',
                          isSelected
                            ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <ChefHat
                            className="h-4 w-4 shrink-0 text-[var(--color-accent-secondary)]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium">
                            {ing.canonicalName}
                            {ing.matchedAlias && (
                              <span className="ml-1 font-normal text-[var(--color-text-muted)]">
                                ({ing.matchedAlias})
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                          {ing.recipeCount} recipes
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {suggestions.cuisines.length > 0 && (
                <div
                  role="group"
                  aria-label="Cuisines"
                  className="border-t border-[var(--color-border-subtle)] pt-1.5"
                >
                  <p className="px-2.5 py-1 text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                    Cuisines
                  </p>
                  {suggestions.cuisines.map((c, idx) => {
                    const optionIndex = cuisineStartIndex + idx;
                    const isSelected = optionIndex === boundedIndex;
                    return (
                      <button
                        key={c.cuisineDisplay}
                        id={`${listboxId}-opt-${optionIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          activateSuggestion({
                            kind: 'cuisine',
                            key: `cuisine-${c.cuisineDisplay}`,
                            item: c,
                          })
                        }
                        className={cn(
                          'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-sm transition-colors',
                          isSelected
                            ? 'bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--cb-beige-200)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Compass
                            className="h-4 w-4 shrink-0 text-[var(--color-accent-primary)]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-medium">{c.cuisineDisplay}</span>
                        </span>
                        <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                          {c.recipeCount} recipes
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
