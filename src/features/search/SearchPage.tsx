import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { SearchX, SlidersHorizontal, Sparkles } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, RecipeCardSkeleton } from '@/components/common';
import { FavouriteButton, RecipeCard, type RecipeDifficulty } from '@/components/recipe';
import { Button, Container, ResponsivePanel, Surface } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useDiscoveryContext } from '@/hooks/useDiscoveryContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useFavourites } from '@/hooks/useFavourites';
import { useScrollCardReveal } from '@/hooks/useScrollCardReveal';
import { evaluateCardAllergy } from '@/services/allergy';
import {
  EMPTY_DISCOVERY_FILTERS,
  ORDERED_CUISINE_GROUPS,
  type DiscoveryFilterState,
  type SortOption,
} from '@/services/search';
import type { CuisineGroup, QuickEasyBucket } from '@/types/catalogue';
import { recordRecentSearch } from '@/utils/recentSearchesStorage';
import { getSearchScrollSnapshot, saveSearchScrollSnapshot } from '@/utils/searchScrollStorage';
import { ActiveFilterChips } from './components/ActiveFilterChips';
import { FilterControls } from './components/FilterControls';
import { GlobalSearchBox } from './components/GlobalSearchBox';
import { SortSelect } from './components/SortSelect';
import { parseSearchFiltersFromParams, serializeSearchFiltersToParams } from './urlState';

const PAGE_SIZE = 24;

function safeScrollWindowTo(top: number): void {
  if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') {
    return;
  }
  try {
    window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: 'auto' });
  } catch {
    // Ignore jsdom or environments without ScrollToOptions support
  }
}

function toggleInArray<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/**
 * Search & Results Page (Blueprint §5.2; Decisions D04, D06, D07, S4-D2..S4-D6).
 * URL query parameters are the single source of truth so reloads, back/forward,
 * and shared links preserve exact search, filter, collection, and sort state.
 */
export function SearchPage() {
  useDocumentTitle('Search Recipes');
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const [searchParams, setSearchParams] = useSearchParams();

  const catalogue = useCatalogue();
  const { preferences, allergies, hasApplicableSearchPreferences } = useDiscoveryContext();
  const { isFavourite, isPending, toggleFavourite } = useFavourites();

  const filters = useMemo(() => parseSearchFiltersFromParams(searchParams), [searchParams]);

  // Keep input text synced when URL changes (back/forward, Clear All, suggestion selection)
  const [queryDraft, setQueryDraft] = useState(filters.query);
  const [prevUrlQuery, setPrevUrlQuery] = useState(filters.query);
  if (filters.query !== prevUrlQuery) {
    setPrevUrlQuery(filters.query);
    setQueryDraft(filters.query);
  }

  // Per-history-entry chunk & scroll restoration:
  // Synchronously restore loaded chunk count on POP navigation so document height matches before
  // React Router's <ScrollRestoration /> and our restoration pass execute.
  const filterKey = searchParams.toString();
  const historyKey = location.key;
  const stateSyncKey = `${historyKey}::${filterKey}`;

  const [visibleCount, setVisibleCount] = useState<number>(() => {
    if (navigationType === 'POP') {
      const snap = getSearchScrollSnapshot(historyKey, filterKey);
      if (snap) {
        return Math.max(PAGE_SIZE, snap.visibleCount);
      }
    }
    return PAGE_SIZE;
  });
  const [settledRestoreKey, setSettledRestoreKey] = useState<string>(() => {
    if (navigationType === 'POP') {
      const snap = getSearchScrollSnapshot(historyKey, filterKey);
      if (snap && snap.scrollY > 0) {
        return '';
      }
    }
    return stateSyncKey;
  });
  const [prevStateSyncKey, setPrevStateSyncKey] = useState(stateSyncKey);
  if (stateSyncKey !== prevStateSyncKey) {
    setPrevStateSyncKey(stateSyncKey);
    const snap = navigationType === 'POP' ? getSearchScrollSnapshot(historyKey, filterKey) : null;
    setVisibleCount(snap ? Math.max(PAGE_SIZE, snap.visibleCount) : PAGE_SIZE);
    setSettledRestoreKey(snap && snap.scrollY > 0 ? '' : stateSyncKey);
  }

  const latestVisibleCountRef = useRef(visibleCount);
  const latestScrollYRef = useRef(0);
  const latestContextRef = useRef({ historyKey, filterKey });
  const isRestoringRef = useRef(settledRestoreKey !== stateSyncKey);
  const isNavigatingAwayRef = useRef(false);

  useLayoutEffect(() => {
    latestVisibleCountRef.current = visibleCount;
    latestContextRef.current = { historyKey, filterKey };
    isRestoringRef.current = settledRestoreKey !== stateSyncKey;
    isNavigatingAwayRef.current = false;
  }, [visibleCount, historyKey, filterKey, settledRestoreKey, stateSyncKey]);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const updateFilters = useCallback(
    (updater: (current: DiscoveryFilterState) => DiscoveryFilterState) => {
      const next = updater(filters);
      setSearchParams(serializeSearchFiltersToParams(next));
    },
    [filters, setSearchParams],
  );

  const allergenNameMap = useMemo(() => {
    if (!catalogue.bundle) return undefined;
    return new Map(catalogue.bundle.allergens.allergens.map((a) => [a.allergenId, a.displayName]));
  }, [catalogue.bundle]);

  const searchResult = useMemo(() => {
    if (!catalogue.engine) return null;
    return catalogue.engine.search(filters);
  }, [catalogue.engine, filters]);

  const visibleRecipes = useMemo(
    () => (searchResult ? searchResult.recipes.slice(0, visibleCount) : []),
    [searchResult, visibleCount],
  );

  const persistCurrentSnapshot = useCallback(
    (overrideScrollY?: number) => {
      if (
        isRestoringRef.current ||
        latestContextRef.current.historyKey !== historyKey ||
        latestContextRef.current.filterKey !== filterKey
      ) {
        return;
      }
      const scrollY =
        overrideScrollY ??
        (typeof window !== 'undefined' ? window.scrollY : latestScrollYRef.current);
      latestScrollYRef.current = scrollY;
      saveSearchScrollSnapshot(historyKey, {
        filterKey,
        visibleCount: latestVisibleCountRef.current,
        scrollY,
      });
    },
    [historyKey, filterKey],
  );

  // Scroll to top cleanly when starting a fresh PUSH search/filter change while already mounted
  const prevScrolledFilterKeyRef = useRef(filterKey);
  useLayoutEffect(() => {
    if (prevScrolledFilterKeyRef.current !== filterKey) {
      prevScrolledFilterKeyRef.current = filterKey;
      if (navigationType !== 'POP') {
        safeScrollWindowTo(0);
        latestScrollYRef.current = 0;
      }
    }
  }, [filterKey, navigationType]);

  // Restore exact scroll position once catalogue results & restored chunks are rendered on POP
  useLayoutEffect(() => {
    if (settledRestoreKey === stateSyncKey) {
      return;
    }
    if (catalogue.status !== 'ready' || !searchResult) {
      return;
    }

    const snap = navigationType === 'POP' ? getSearchScrollSnapshot(historyKey, filterKey) : null;
    if (!snap || snap.scrollY <= 0) {
      isRestoringRef.current = false;
      const rafId = window.requestAnimationFrame(() => {
        setSettledRestoreKey(stateSyncKey);
      });
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }

    const targetY = snap.scrollY;
    let cancelled = false;
    let userInteracted = false;
    let rafId1: number | null = null;
    let rafId2: number | null = null;

    const markUserInteracted = () => {
      userInteracted = true;
    };

    safeScrollWindowTo(targetY);
    latestScrollYRef.current = targetY;

    window.addEventListener('wheel', markUserInteracted, { passive: true, once: true });
    window.addEventListener('touchstart', markUserInteracted, { passive: true, once: true });

    rafId1 = window.requestAnimationFrame(() => {
      rafId1 = null;
      if (cancelled) return;
      if (!userInteracted && Math.abs(window.scrollY - targetY) > 2) {
        safeScrollWindowTo(targetY);
      }
      rafId2 = window.requestAnimationFrame(() => {
        rafId2 = null;
        if (cancelled) return;
        if (!userInteracted && Math.abs(window.scrollY - targetY) > 2) {
          safeScrollWindowTo(targetY);
        }
        latestScrollYRef.current = window.scrollY;
        isRestoringRef.current = false;
        setSettledRestoreKey(stateSyncKey);
      });
    });

    return () => {
      cancelled = true;
      if (rafId1 !== null) {
        window.cancelAnimationFrame(rafId1);
      }
      if (rafId2 !== null) {
        window.cancelAnimationFrame(rafId2);
      }
      window.removeEventListener('wheel', markUserInteracted);
      window.removeEventListener('touchstart', markUserInteracted);
    };
  }, [
    settledRestoreKey,
    stateSyncKey,
    catalogue.status,
    searchResult,
    navigationType,
    historyKey,
    filterKey,
  ]);

  // Keep per-history-entry snapshot updated when chunks increase, on scroll, and before unmount
  useEffect(() => {
    if (settledRestoreKey !== stateSyncKey) {
      return;
    }
    persistCurrentSnapshot();
  }, [visibleCount, settledRestoreKey, stateSyncKey, persistCurrentSnapshot]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    let rafId: number | null = null;
    const handleScroll = () => {
      if (isRestoringRef.current || isNavigatingAwayRef.current) {
        return;
      }
      latestScrollYRef.current = window.scrollY;
      if (rafId !== null) {
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!isNavigatingAwayRef.current) {
          persistCurrentSnapshot(window.scrollY);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (
        !isRestoringRef.current &&
        !isNavigatingAwayRef.current &&
        latestContextRef.current.historyKey === historyKey &&
        latestContextRef.current.filterKey === filterKey
      ) {
        saveSearchScrollSnapshot(historyKey, {
          filterKey,
          visibleCount: latestVisibleCountRef.current,
          scrollY: latestScrollYRef.current,
        });
      }
    };
  }, [historyKey, filterKey, persistCurrentSnapshot]);

  const searchReveal = useScrollCardReveal({
    scopeKey: `search-${stateSyncKey}`,
    enabled: catalogue.status === 'ready',
    ready: settledRestoreKey === stateSyncKey,
  });

  const activeFilterCount =
    filters.cuisineGroups.length +
    filters.cuisines.length +
    filters.timeBuckets.length +
    filters.difficulties.length +
    filters.courses.length +
    (filters.collectionId ? 1 : 0);

  /**
   * Explicit D04 / S4-D5 action: applies saved cooking preferences as visible,
   * removable Search filters — never applied silently.
   */
  const handleApplyMyPreferences = useCallback(() => {
    if (!preferences) return;
    const groupSet = new Set<string>(ORDERED_CUISINE_GROUPS);
    const prefGroups: CuisineGroup[] = [];
    const prefCuisines: string[] = [];

    for (const c of preferences.preferredCuisines) {
      if (groupSet.has(c)) {
        prefGroups.push(c as CuisineGroup);
      } else if (c.trim()) {
        prefCuisines.push(c.trim());
      }
    }

    const prefDifficulties: RecipeDifficulty[] =
      preferences.preferredDifficulty !== 'any' ? [preferences.preferredDifficulty] : [];
    const prefTimes: QuickEasyBucket[] =
      preferences.cookingTimePreference !== 'any' ? [preferences.cookingTimePreference] : [];

    updateFilters((cur) => ({
      ...cur,
      cuisineGroups: Array.from(new Set([...cur.cuisineGroups, ...prefGroups])),
      cuisines: Array.from(new Set([...cur.cuisines, ...prefCuisines])),
      difficulties: Array.from(new Set([...cur.difficulties, ...prefDifficulties])),
      timeBuckets: Array.from(new Set([...cur.timeBuckets, ...prefTimes])),
    }));
  }, [preferences, updateFilters]);

  const handleClearAllFilters = useCallback(() => {
    updateFilters((cur) => ({
      ...EMPTY_DISCOVERY_FILTERS,
      query: cur.query,
      sort: cur.sort,
    }));
  }, [updateFilters]);

  const filterControlsElement = catalogue.engine ? (
    <FilterControls
      facets={catalogue.engine.facets}
      filters={filters}
      onToggleCuisineGroup={(group) =>
        updateFilters((cur) => ({
          ...cur,
          cuisineGroups: toggleInArray(cur.cuisineGroups, group),
        }))
      }
      onToggleCuisine={(cuisine) =>
        updateFilters((cur) => ({
          ...cur,
          cuisines: toggleInArray(cur.cuisines, cuisine),
        }))
      }
      onToggleTimeBucket={(bucket) =>
        updateFilters((cur) => ({
          ...cur,
          timeBuckets: toggleInArray(cur.timeBuckets, bucket),
        }))
      }
      onToggleDifficulty={(diff) =>
        updateFilters((cur) => ({
          ...cur,
          difficulties: toggleInArray(cur.difficulties, diff),
        }))
      }
      onToggleCourse={(course) =>
        updateFilters((cur) => ({
          ...cur,
          courses: toggleInArray(cur.courses, course),
        }))
      }
      onClearAll={handleClearAllFilters}
      showMyPreferencesAction={hasApplicableSearchPreferences}
      onApplyMyPreferences={() => {
        handleApplyMyPreferences();
        setMobileFiltersOpen(false);
      }}
    />
  ) : null;

  return (
    <div className="pb-8">
      <PageHeader
        eyebrow="Catalogue discovery"
        title="Search Recipes"
        description="Search locally by recipe name, ingredient, Hindi or English alias, or regional cuisine."
      />

      <Container className="space-y-5">
        {/* Search bar + top controls */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-2xl">
            <GlobalSearchBox
              value={queryDraft}
              onChange={(next) => {
                setQueryDraft(next);
                if (next === '' && filters.query !== '') {
                  updateFilters((cur) => ({ ...cur, query: '' }));
                }
              }}
              engine={catalogue.engine}
              onSubmitQuery={(submitted) =>
                updateFilters((cur) => ({ ...cur, query: submitted.trim() }))
              }
              onSelectRecipe={(recipe) => updateFilters((cur) => ({ ...cur, query: recipe.name }))}
              onSelectIngredient={(ing) =>
                updateFilters((cur) => ({ ...cur, query: ing.canonicalName }))
              }
              onSelectCuisine={(c) =>
                updateFilters((cur) => ({
                  ...cur,
                  cuisines: cur.cuisines.includes(c.cuisineDisplay)
                    ? cur.cuisines
                    : [...cur.cuisines, c.cuisineDisplay],
                }))
              }
              onSelectRecentRecipe={(entry) =>
                void navigate(buildRecipeDetailsPath(entry.recipeId))
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 max-sm:gap-2 lg:justify-end">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setMobileFiltersOpen(true)}
              leadingIcon={<SlidersHorizontal className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" />}
              className="lg:hidden max-sm:min-h-9 max-sm:w-auto max-sm:shrink-0 max-sm:gap-1.5 max-sm:px-3 max-sm:py-1.5 max-sm:text-xs"
            >
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </Button>

            {hasApplicableSearchPreferences && (
              <Button
                variant="secondary"
                size="md"
                onClick={handleApplyMyPreferences}
                leadingIcon={<Sparkles className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" />}
                className="lg:hidden max-sm:min-h-9 max-sm:w-auto max-sm:shrink-0 max-sm:gap-1.5 max-sm:px-3 max-sm:py-1.5 max-sm:text-xs"
              >
                My preferences
              </Button>
            )}

            <SortSelect
              value={filters.sort}
              onChange={(nextSort: SortOption) =>
                updateFilters((cur) => ({ ...cur, sort: nextSort }))
              }
            />
          </div>
        </div>

        {/* Active filter chips + Clear All */}
        <ActiveFilterChips
          filters={filters}
          onRemoveCuisineGroup={(group) =>
            updateFilters((cur) => ({
              ...cur,
              cuisineGroups: cur.cuisineGroups.filter((g) => g !== group),
            }))
          }
          onRemoveCuisine={(cuisine) =>
            updateFilters((cur) => ({
              ...cur,
              cuisines: cur.cuisines.filter((c) => c !== cuisine),
            }))
          }
          onRemoveTimeBucket={(bucket) =>
            updateFilters((cur) => ({
              ...cur,
              timeBuckets: cur.timeBuckets.filter((b) => b !== bucket),
            }))
          }
          onRemoveDifficulty={(diff) =>
            updateFilters((cur) => ({
              ...cur,
              difficulties: cur.difficulties.filter((d) => d !== diff),
            }))
          }
          onRemoveCourse={(course) =>
            updateFilters((cur) => ({
              ...cur,
              courses: cur.courses.filter((c) => c !== course),
            }))
          }
          onRemoveCollection={() => updateFilters((cur) => ({ ...cur, collectionId: null }))}
          onClearAll={handleClearAllFilters}
        />

        {catalogue.status === 'error' ? (
          <ErrorState
            title="Unable to load recipes"
            message={
              catalogue.error?.message ??
              'Could not load the recipe catalogue. Please check your connection and try again.'
            }
            preservedInputNote={
              queryDraft
                ? `Your search "${queryDraft}" and selected filters are preserved.`
                : 'Your selected filters and saved personal data remain preserved.'
            }
            onRetry={catalogue.retry}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start">
            {/* Desktop sidebar filters: sticky below header with independent vertical scrolling */}
            <aside aria-label="Search filters" className="hidden lg:sticky lg:top-20 lg:block">
              <Surface
                variant="elevated"
                padding="none"
                radius="lg"
                className="flex max-h-[calc(100dvh-6rem)] flex-col overflow-hidden"
              >
                <div className="shrink-0 border-b border-[var(--color-border-subtle)] px-4 py-3">
                  <h2 className="text-lg font-semibold">Filters</h2>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                  {filterControlsElement ?? (
                    <p className="text-sm text-[var(--color-text-muted)]">Loading filters…</p>
                  )}
                </div>
              </Surface>
            </aside>

            {/* Results column */}
            <div className="min-w-0 space-y-4">
              <h2 className="sr-only">Search results</h2>
              {catalogue.status === 'loading' || !searchResult ? (
                <div
                  role="status"
                  aria-busy="true"
                  aria-label="Loading search results"
                  className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
                >
                  {Array.from({ length: 6 }, (_, i) => (
                    <RecipeCardSkeleton key={i} variant="mobile-grid" />
                  ))}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--color-text-secondary)]">
                    <p aria-live="polite">
                      {searchResult.totalCount === 0
                        ? 'No matching recipes found'
                        : searchResult.totalCount === 1
                          ? 'Showing 1 of 1 recipe'
                          : `Showing ${visibleRecipes.length.toLocaleString()} of ${searchResult.totalCount.toLocaleString()} recipes`}
                      {filters.query.trim() ? ` for "${filters.query.trim()}"` : ''}
                    </p>
                  </div>

                  {searchResult.totalCount === 0 ? (
                    <EmptyState
                      icon={<SearchX className="h-7 w-7" />}
                      title="No recipes match your current search"
                      description="Try relaxing a filter or exploring one of these real alternatives from our catalogue."
                      action={
                        <div className="flex flex-wrap justify-center gap-2">
                          {searchResult.recoverySuggestions.map((suggestion) => (
                            <Button
                              key={suggestion.id}
                              variant="secondary"
                              size="sm"
                              onClick={() => updateFilters(() => suggestion.nextFilters)}
                            >
                              {suggestion.label} ({suggestion.resultCount.toLocaleString()})
                            </Button>
                          ))}
                          {searchResult.recoverySuggestions.length === 0 && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => updateFilters(() => EMPTY_DISCOVERY_FILTERS)}
                            >
                              Reset search
                            </Button>
                          )}
                        </div>
                      }
                    />
                  ) : (
                    <>
                      <div
                        data-testid="search-results-grid"
                        className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
                      >
                        {visibleRecipes.map((recipe) => {
                          const allergy = evaluateCardAllergy(recipe, allergies, allergenNameMap);
                          return (
                            <div
                              key={recipe.recipeId}
                              ref={searchReveal.registerCard}
                              className="cb-scroll-slot h-full"
                            >
                              <div className="cb-scroll-card h-full">
                                <RecipeCard
                                  recipeId={recipe.recipeId}
                                  name={recipe.name}
                                  cuisineDisplay={recipe.cuisineDisplay}
                                  totalTimeMins={recipe.totalTimeMins}
                                  difficulty={recipe.difficulty}
                                  placeholderKey={recipe.placeholderKey}
                                  to={buildRecipeDetailsPath(recipe.recipeId)}
                                  onSelect={() => {
                                    persistCurrentSnapshot();
                                    isNavigatingAwayRef.current = true;
                                    if (filters.query.trim().length > 0) {
                                      recordRecentSearch({
                                        recipeId: recipe.recipeId,
                                        name: recipe.name,
                                        cuisineDisplay: recipe.cuisineDisplay,
                                        totalTimeMins: recipe.totalTimeMins,
                                      });
                                    }
                                  }}
                                  allergyIndicator={allergy.status}
                                  allergyLabel={allergy.label}
                                  metaNote={
                                    recipe.isDietLikeCourse ? undefined : recipe.courseDisplay
                                  }
                                  mobileCompactGrid
                                  action={
                                    <FavouriteButton
                                      recipeName={recipe.name}
                                      isFavourite={isFavourite(recipe.recipeId)}
                                      isPending={isPending(recipe.recipeId)}
                                      compactOnMobile
                                      onToggle={() =>
                                        void toggleFavourite(recipe.recipeId, recipe.name)
                                      }
                                    />
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {visibleRecipes.length < searchResult.totalCount && (
                        <div className="flex justify-center pt-4">
                          <Button
                            variant="secondary"
                            size="lg"
                            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                          >
                            Load more recipes (
                            {(searchResult.totalCount - visibleRecipes.length).toLocaleString()}{' '}
                            remaining)
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Container>

      {/* Mobile / tablet filter drawer using Stage 3 ResponsivePanel */}
      <ResponsivePanel
        isOpen={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filter Recipes"
        description="OR within each category, AND across categories."
        footer={
          <Button variant="primary" onClick={() => setMobileFiltersOpen(false)}>
            Show {searchResult ? searchResult.totalCount.toLocaleString() : ''} recipes
          </Button>
        }
      >
        {filterControlsElement}
      </ResponsivePanel>
    </div>
  );
}

export default SearchPage;
