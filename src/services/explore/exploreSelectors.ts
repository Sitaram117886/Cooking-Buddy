import type { RecipePlaceholderKey } from '@/components/recipe';
import type { CatalogueRecipeSummary, CuisineGroup, QuickEasyBucket } from '@/types/catalogue';

export interface BrowseByCuisineItem {
  readonly group: CuisineGroup;
  readonly label: string;
  readonly description: string;
  readonly placeholderKey: RecipePlaceholderKey;
  readonly recipeCount: number;
  readonly isPreferred: boolean;
}

export type QuickEasyExploreBucket = Exclude<QuickEasyBucket, 'over_45'>;

export const QUICK_EASY_EXPLORE_BUCKETS: readonly {
  readonly id: QuickEasyExploreBucket;
  readonly label: string;
}[] = [
  { id: 'under_15', label: 'Under 15 mins' },
  { id: '15_to_30', label: '15–30 mins' },
  { id: '30_to_45', label: '30–45 mins' },
] as const;

const CUISINE_GROUP_METADATA: readonly {
  readonly group: CuisineGroup;
  readonly label: string;
  readonly description: string;
  readonly placeholderKey: RecipePlaceholderKey;
}[] = [
  {
    group: 'Indian',
    label: 'Indian',
    description: 'Regional home cooking from North, South, East, and West India.',
    placeholderKey: 'placeholder-indian',
  },
  {
    group: 'Continental',
    label: 'Continental',
    description: 'Continental, Italian, French, Mediterranean, and European classics.',
    placeholderKey: 'placeholder-continental',
  },
  {
    group: 'Other',
    label: 'Other',
    description: 'Asian, Middle Eastern, Mexican, fusion, and world kitchen dishes.',
    placeholderKey: 'placeholder-other',
  },
];

function buildPreferredMatchers(preferredCuisines: readonly string[]): ReadonlySet<string> {
  return new Set(preferredCuisines.map((c) => c.trim().toLowerCase()).filter(Boolean));
}

/**
 * Returns the three Blueprint §5.1 cuisine groups with verified counts.
 * Per Decision D04, preferred cuisines prioritize ordering without ever hiding other groups.
 */
export function getBrowseByCuisineSummaries(
  recipes: readonly CatalogueRecipeSummary[],
  preferredCuisines: readonly string[] = [],
): BrowseByCuisineItem[] {
  const counts = new Map<CuisineGroup, number>();
  const preferredGroups = new Set<CuisineGroup>();
  const prefSet = buildPreferredMatchers(preferredCuisines);

  for (const r of recipes) {
    counts.set(r.cuisineGroup, (counts.get(r.cuisineGroup) ?? 0) + 1);
    if (prefSet.has(r.cuisineGroup.toLowerCase()) || prefSet.has(r.cuisineDisplay.toLowerCase())) {
      preferredGroups.add(r.cuisineGroup);
    }
  }

  const items: BrowseByCuisineItem[] = CUISINE_GROUP_METADATA.map((meta) => ({
    ...meta,
    recipeCount: counts.get(meta.group) ?? 0,
    isPreferred: preferredGroups.has(meta.group),
  }));

  if (preferredGroups.size === 0) {
    return items;
  }

  return [...items].sort((a, b) => Number(b.isPreferred) - Number(a.isPreferred));
}

export function getQuickEasyBucketCounts(
  recipes: readonly CatalogueRecipeSummary[],
): Readonly<Record<QuickEasyExploreBucket, number>> {
  const counts: Record<QuickEasyExploreBucket, number> = {
    under_15: 0,
    '15_to_30': 0,
    '30_to_45': 0,
  };
  for (const r of recipes) {
    if (
      r.quickEasyBucket === 'under_15' ||
      r.quickEasyBucket === '15_to_30' ||
      r.quickEasyBucket === '30_to_45'
    ) {
      counts[r.quickEasyBucket] += 1;
    }
  }
  return counts;
}

/**
 * Returns a deterministic slice of Quick & Easy recipes for the selected time bucket (Blueprint §5.1).
 * Per Decision D04, preferred cuisines are prioritized first without hiding non-preferred recipes.
 */
export function getQuickAndEasyRecipes(
  recipes: readonly CatalogueRecipeSummary[],
  bucket: QuickEasyExploreBucket,
  preferredCuisines: readonly string[] = [],
  limit = 6,
): CatalogueRecipeSummary[] {
  const prefSet = buildPreferredMatchers(preferredCuisines);
  const matching = recipes.filter((r) => r.quickEasyBucket === bucket);

  const isPreferred = (r: CatalogueRecipeSummary) =>
    prefSet.size > 0 &&
    (prefSet.has(r.cuisineGroup.toLowerCase()) || prefSet.has(r.cuisineDisplay.toLowerCase()));

  matching.sort((a, b) => {
    const prefDiff = Number(isPreferred(b)) - Number(isPreferred(a));
    if (prefDiff !== 0) return prefDiff;
    if (a.totalTimeMins !== b.totalTimeMins) return a.totalTimeMins - b.totalTimeMins;
    return a.recipeId.localeCompare(b.recipeId);
  });

  return matching.slice(0, limit);
}
