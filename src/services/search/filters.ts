import type { RecipeDifficulty } from '@/components/recipe';
import {
  getFeaturedCollectionById,
  type FeaturedCollectionId,
} from '@/services/explore/featuredCollections';
import type { CatalogueRecipeSummary, CuisineGroup, QuickEasyBucket } from '@/types/catalogue';

/** Blueprint §5.2 + Decision D06: ONLY these three sort options are permitted in V1.0. */
export type SortOption = 'relevance' | 'quickest' | 'az';

export const APPROVED_SORT_OPTIONS: readonly {
  readonly value: SortOption;
  readonly label: string;
}[] = [
  { value: 'relevance', label: 'Most Relevant' },
  { value: 'quickest', label: 'Quickest to Cook' },
  { value: 'az', label: 'A–Z' },
] as const;

export const TIME_BUCKET_LABELS: Readonly<Record<QuickEasyBucket, string>> = {
  under_15: 'Under 15 mins',
  '15_to_30': '15–30 mins',
  '30_to_45': '30–45 mins',
  over_45: 'Over 45 mins',
};

export const ORDERED_TIME_BUCKETS: readonly QuickEasyBucket[] = [
  'under_15',
  '15_to_30',
  '30_to_45',
  'over_45',
];

export const ORDERED_CUISINE_GROUPS: readonly CuisineGroup[] = ['Indian', 'Continental', 'Other'];

export const ORDERED_DIFFICULTIES: readonly RecipeDifficulty[] = ['Easy', 'Medium', 'Hard'];

export interface DiscoveryFilterState {
  readonly query: string;
  readonly cuisineGroups: readonly CuisineGroup[];
  readonly cuisines: readonly string[];
  readonly timeBuckets: readonly QuickEasyBucket[];
  readonly difficulties: readonly RecipeDifficulty[];
  readonly courses: readonly string[];
  readonly collectionId: FeaturedCollectionId | null;
  readonly sort: SortOption;
}

export const EMPTY_DISCOVERY_FILTERS: DiscoveryFilterState = {
  query: '',
  cuisineGroups: [],
  cuisines: [],
  timeBuckets: [],
  difficulties: [],
  courses: [],
  collectionId: null,
  sort: 'relevance',
};

export interface FacetOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
  readonly count: number;
}

export interface DiscoveryFilterFacets {
  readonly cuisineGroups: readonly FacetOption<CuisineGroup>[];
  readonly cuisines: readonly FacetOption<string>[];
  readonly timeBuckets: readonly FacetOption<QuickEasyBucket>[];
  readonly difficulties: readonly FacetOption<RecipeDifficulty>[];
  /** Strictly excludes isDietLikeSourceLabel: true courses per D07 & S4-D4. */
  readonly courses: readonly FacetOption<string>[];
}

export function isApprovedSortOption(value: string): value is SortOption {
  return value === 'relevance' || value === 'quickest' || value === 'az';
}

export function hasActiveFilters(filters: DiscoveryFilterState): boolean {
  return (
    filters.cuisineGroups.length > 0 ||
    filters.cuisines.length > 0 ||
    filters.timeBuckets.length > 0 ||
    filters.difficulties.length > 0 ||
    filters.courses.length > 0 ||
    filters.collectionId !== null
  );
}

/**
 * Extracts verified facet options directly from the curated discovery index.
 * Per D07 & S4-D4, diet-like raw Course labels (`isDietLikeCourse: true`) are excluded
 * from Course filter options without removing those recipes from the catalogue.
 */
export function extractFilterFacets(
  recipes: readonly CatalogueRecipeSummary[],
): DiscoveryFilterFacets {
  const groupCounts = new Map<CuisineGroup, number>();
  const cuisineCounts = new Map<string, number>();
  const timeCounts = new Map<QuickEasyBucket, number>();
  const diffCounts = new Map<RecipeDifficulty, number>();
  const courseCounts = new Map<string, number>();

  for (const r of recipes) {
    groupCounts.set(r.cuisineGroup, (groupCounts.get(r.cuisineGroup) ?? 0) + 1);
    cuisineCounts.set(r.cuisineDisplay, (cuisineCounts.get(r.cuisineDisplay) ?? 0) + 1);
    timeCounts.set(r.quickEasyBucket, (timeCounts.get(r.quickEasyBucket) ?? 0) + 1);
    diffCounts.set(r.difficulty, (diffCounts.get(r.difficulty) ?? 0) + 1);
    if (!r.isDietLikeCourse) {
      courseCounts.set(r.courseDisplay, (courseCounts.get(r.courseDisplay) ?? 0) + 1);
    }
  }

  return {
    cuisineGroups: ORDERED_CUISINE_GROUPS.map((group) => ({
      value: group,
      label: group,
      count: groupCounts.get(group) ?? 0,
    })),
    cuisines: Array.from(cuisineCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ value: label, label, count })),
    timeBuckets: ORDERED_TIME_BUCKETS.map((bucket) => ({
      value: bucket,
      label: TIME_BUCKET_LABELS[bucket],
      count: timeCounts.get(bucket) ?? 0,
    })),
    difficulties: ORDERED_DIFFICULTIES.map((diff) => ({
      value: diff,
      label: diff,
      count: diffCounts.get(diff) ?? 0,
    })),
    courses: Array.from(courseCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => ({ value: label, label, count })),
  };
}

/**
 * Multi-select filter matching (Blueprint §5.2, S4-D4):
 * - OR within each filter category
 * - AND across different filter categories
 */
export function matchesDiscoveryFilters(
  recipe: CatalogueRecipeSummary,
  filters: DiscoveryFilterState,
): boolean {
  if (filters.collectionId !== null) {
    const collection = getFeaturedCollectionById(filters.collectionId);
    if (collection && !collection.matches(recipe)) {
      return false;
    }
  }

  if (filters.cuisineGroups.length > 0 && !filters.cuisineGroups.includes(recipe.cuisineGroup)) {
    return false;
  }

  if (filters.cuisines.length > 0 && !filters.cuisines.includes(recipe.cuisineDisplay)) {
    return false;
  }

  if (filters.timeBuckets.length > 0 && !filters.timeBuckets.includes(recipe.quickEasyBucket)) {
    return false;
  }

  if (filters.difficulties.length > 0 && !filters.difficulties.includes(recipe.difficulty)) {
    return false;
  }

  if (filters.courses.length > 0 && !filters.courses.includes(recipe.courseDisplay)) {
    return false;
  }

  return true;
}

export interface ScoredRecipe {
  readonly recipe: CatalogueRecipeSummary;
  readonly score: number;
}

/**
 * Deterministic sorting strictly limited to Most Relevant, Quickest to Cook, and A–Z (D06).
 */
export function sortScoredRecipes(
  items: readonly ScoredRecipe[],
  sort: SortOption,
): CatalogueRecipeSummary[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sort === 'quickest') {
      if (a.recipe.totalTimeMins !== b.recipe.totalTimeMins) {
        return a.recipe.totalTimeMins - b.recipe.totalTimeMins;
      }
      if (b.score !== a.score) return b.score - a.score;
      return (
        a.recipe.name.localeCompare(b.recipe.name) ||
        a.recipe.recipeId.localeCompare(b.recipe.recipeId)
      );
    }

    if (sort === 'az') {
      return (
        a.recipe.name.localeCompare(b.recipe.name) ||
        a.recipe.recipeId.localeCompare(b.recipe.recipeId)
      );
    }

    // 'relevance'
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (a.recipe.totalTimeMins !== b.recipe.totalTimeMins) {
      return a.recipe.totalTimeMins - b.recipe.totalTimeMins;
    }
    return (
      a.recipe.name.localeCompare(b.recipe.name) ||
      a.recipe.recipeId.localeCompare(b.recipe.recipeId)
    );
  });

  return copy.map((item) => item.recipe);
}
