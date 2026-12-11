import type { RecipeDifficulty } from '@/components/recipe';
import {
  isFeaturedCollectionId,
  type FeaturedCollectionId,
} from '@/services/explore/featuredCollections';
import {
  ORDERED_CUISINE_GROUPS,
  ORDERED_DIFFICULTIES,
  ORDERED_TIME_BUCKETS,
  isApprovedSortOption,
  type DiscoveryFilterState,
  type SortOption,
} from '@/services/search';
import type { CuisineGroup, QuickEasyBucket } from '@/types/catalogue';

/** Approved Stage 4 URL parameters (STAGE_4_IMPLEMENTATION_PLAN Unit 3). */
export const SEARCH_URL_PARAMS = {
  QUERY: 'q',
  CUISINE_GROUP: 'cuisineGroup',
  CUISINE: 'cuisine',
  TIME: 'time',
  DIFFICULTY: 'difficulty',
  COURSE: 'course',
  COLLECTION: 'collection',
  SORT: 'sort',
} as const;

const VALID_GROUPS = new Set<string>(ORDERED_CUISINE_GROUPS);
const VALID_TIMES = new Set<string>(ORDERED_TIME_BUCKETS);
const VALID_DIFFICULTIES = new Set<string>(ORDERED_DIFFICULTIES);

/** Diet-like raw Course labels explicitly excluded from Course filtering (D07, S4-D4). */
const EXCLUDED_DIET_LIKE_COURSES = new Set<string>([
  'Vegetarian',
  'Eggetarian',
  'No Onion No Garlic (Sattvic)',
  'High Protein Vegetarian',
  'Vegan',
  'Sugar Free Diet',
  'Non Vegeterian',
]);

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

export function parseSearchFiltersFromParams(params: URLSearchParams): DiscoveryFilterState {
  const query = params.get(SEARCH_URL_PARAMS.QUERY) ?? '';

  const cuisineGroups = uniqueStrings(params.getAll(SEARCH_URL_PARAMS.CUISINE_GROUP)).filter(
    (g): g is CuisineGroup => VALID_GROUPS.has(g),
  );

  const cuisines = uniqueStrings(params.getAll(SEARCH_URL_PARAMS.CUISINE));

  const timeBuckets = uniqueStrings(params.getAll(SEARCH_URL_PARAMS.TIME)).filter(
    (t): t is QuickEasyBucket => VALID_TIMES.has(t),
  );

  const difficulties = uniqueStrings(params.getAll(SEARCH_URL_PARAMS.DIFFICULTY)).filter(
    (d): d is RecipeDifficulty => VALID_DIFFICULTIES.has(d),
  );

  const courses = uniqueStrings(params.getAll(SEARCH_URL_PARAMS.COURSE)).filter(
    (c) => !EXCLUDED_DIET_LIKE_COURSES.has(c),
  );

  const rawCollection = params.get(SEARCH_URL_PARAMS.COLLECTION);
  const collectionId: FeaturedCollectionId | null =
    rawCollection && isFeaturedCollectionId(rawCollection) ? rawCollection : null;

  const rawSort = params.get(SEARCH_URL_PARAMS.SORT);
  const sort: SortOption = rawSort && isApprovedSortOption(rawSort) ? rawSort : 'relevance';

  return {
    query,
    cuisineGroups,
    cuisines,
    timeBuckets,
    difficulties,
    courses,
    collectionId,
    sort,
  };
}

export function serializeSearchFiltersToParams(filters: DiscoveryFilterState): URLSearchParams {
  const params = new URLSearchParams();

  const trimmedQuery = filters.query.trim();
  if (trimmedQuery) {
    params.set(SEARCH_URL_PARAMS.QUERY, trimmedQuery);
  }
  for (const g of uniqueStrings(filters.cuisineGroups)) {
    if (VALID_GROUPS.has(g)) params.append(SEARCH_URL_PARAMS.CUISINE_GROUP, g);
  }
  for (const c of uniqueStrings(filters.cuisines)) {
    params.append(SEARCH_URL_PARAMS.CUISINE, c);
  }
  for (const t of uniqueStrings(filters.timeBuckets)) {
    if (VALID_TIMES.has(t)) params.append(SEARCH_URL_PARAMS.TIME, t);
  }
  for (const d of uniqueStrings(filters.difficulties)) {
    if (VALID_DIFFICULTIES.has(d)) params.append(SEARCH_URL_PARAMS.DIFFICULTY, d);
  }
  for (const course of uniqueStrings(filters.courses)) {
    if (!EXCLUDED_DIET_LIKE_COURSES.has(course)) {
      params.append(SEARCH_URL_PARAMS.COURSE, course);
    }
  }
  if (filters.collectionId && isFeaturedCollectionId(filters.collectionId)) {
    params.set(SEARCH_URL_PARAMS.COLLECTION, filters.collectionId);
  }
  if (filters.sort !== 'relevance' && isApprovedSortOption(filters.sort)) {
    params.set(SEARCH_URL_PARAMS.SORT, filters.sort);
  }

  return params;
}

export function buildSearchUrl(filters: Partial<DiscoveryFilterState>): string {
  const params = serializeSearchFiltersToParams({
    query: filters.query ?? '',
    cuisineGroups: filters.cuisineGroups ?? [],
    cuisines: filters.cuisines ?? [],
    timeBuckets: filters.timeBuckets ?? [],
    difficulties: filters.difficulties ?? [],
    courses: filters.courses ?? [],
    collectionId: filters.collectionId ?? null,
    sort: filters.sort ?? 'relevance',
  });
  const qs = params.toString();
  return qs ? `/search?${qs}` : '/search';
}
