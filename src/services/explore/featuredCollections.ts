import type { RecipePlaceholderKey } from '@/components/recipe';
import type { CatalogueRecipeSummary } from '@/types/catalogue';

export type FeaturedCollectionId =
  | 'north-indian-classics'
  | 'south-indian-kitchen'
  | '30-minute-meals'
  | 'snacks-and-appetizers'
  | 'continental-table'
  | 'desserts';

/** Exact 14 curated South Indian cuisine display labels verified in STAGE_4_DECISION_LOG S4-D3 (706 recipes). */
export const SOUTH_INDIAN_CUISINE_LABELS: ReadonlySet<string> = new Set([
  'South Indian Recipes',
  'Karnataka',
  'Tamil Nadu',
  'Andhra',
  'Kerala Recipes',
  'Mangalorean',
  'Chettinad',
  'Coorg',
  'Hyderabadi',
  'Udupi',
  'North Karnataka',
  'Malabar',
  'Coastal Karnataka',
  'South Karnataka',
]);

/** Exact main-meal courses for 30-Minute Meals (STAGE_4_DECISION_LOG S4-D3, 261 recipes). */
export const MAIN_MEAL_COURSES: ReadonlySet<string> = new Set([
  'Lunch',
  'Dinner',
  'Main Course',
  'One Pot Dish',
]);

export interface FeaturedCollectionDefinition {
  readonly id: FeaturedCollectionId;
  readonly title: string;
  readonly description: string;
  readonly placeholderKey: RecipePlaceholderKey;
  readonly illustrationAssetId: string;
  readonly matches: (recipe: CatalogueRecipeSummary) => boolean;
}

export interface FeaturedCollectionSummary extends FeaturedCollectionDefinition {
  readonly recipeCount: number;
}

/**
 * Six formally approved, strictly rule-based Featured Collections (Blueprint §5.1, S4-D3).
 * Zero fabricated popularity, seasonal, or dietary claims.
 */
export const FEATURED_COLLECTIONS: readonly FeaturedCollectionDefinition[] = [
  {
    id: 'north-indian-classics',
    title: 'North Indian Classics',
    description: 'Traditional North Indian curries, breads, dals, and comforting everyday dishes.',
    placeholderKey: 'placeholder-indian',
    illustrationAssetId: 'food-002',
    matches: (recipe) => recipe.cuisineDisplay === 'North Indian Recipes',
  },
  {
    id: 'south-indian-kitchen',
    title: 'South Indian Kitchen',
    description:
      'Regional dishes spanning South Indian, Karnataka, Tamil Nadu, Andhra, Kerala, Chettinad, and coastal traditions.',
    placeholderKey: 'placeholder-indian',
    illustrationAssetId: 'food-006',
    matches: (recipe) => SOUTH_INDIAN_CUISINE_LABELS.has(recipe.cuisineDisplay),
  },
  {
    id: '30-minute-meals',
    title: '30-Minute Meals',
    description: 'Lunch, dinner, main course, and one-pot recipes ready in 30 minutes or less.',
    placeholderKey: 'placeholder-indian',
    illustrationAssetId: 'food-001',
    matches: (recipe) =>
      recipe.totalTimeMins > 0 &&
      recipe.totalTimeMins <= 30 &&
      MAIN_MEAL_COURSES.has(recipe.courseDisplay),
  },
  {
    id: 'snacks-and-appetizers',
    title: 'Snacks & Appetizers',
    description: 'Tea-time snacks, chaats, small plates, and starters from across the catalogue.',
    placeholderKey: 'placeholder-other',
    illustrationAssetId: 'food-054',
    matches: (recipe) => recipe.courseDisplay === 'Snack' || recipe.courseDisplay === 'Appetizer',
  },
  {
    id: 'continental-table',
    title: 'Continental Table',
    description: 'Continental, Italian, French, Mediterranean, and European recipes.',
    placeholderKey: 'placeholder-continental',
    illustrationAssetId: 'food-074',
    matches: (recipe) => recipe.cuisineGroup === 'Continental',
  },
  {
    id: 'desserts',
    title: 'Desserts',
    description: 'Sweets, puddings, baked treats, and festive desserts across all cuisines.',
    placeholderKey: 'placeholder-other',
    illustrationAssetId: 'food-090',
    matches: (recipe) => recipe.courseDisplay === 'Dessert',
  },
] as const;

const COLLECTION_BY_ID = new Map<FeaturedCollectionId, FeaturedCollectionDefinition>(
  FEATURED_COLLECTIONS.map((col) => [col.id, col]),
);

export function isFeaturedCollectionId(value: string): value is FeaturedCollectionId {
  return COLLECTION_BY_ID.has(value as FeaturedCollectionId);
}

export function getFeaturedCollectionById(
  id: FeaturedCollectionId | null | undefined,
): FeaturedCollectionDefinition | undefined {
  if (!id) return undefined;
  return COLLECTION_BY_ID.get(id);
}

export function getFeaturedCollectionSummaries(
  recipes: readonly CatalogueRecipeSummary[],
): FeaturedCollectionSummary[] {
  return FEATURED_COLLECTIONS.map((col) => {
    let count = 0;
    for (const recipe of recipes) {
      if (col.matches(recipe)) {
        count += 1;
      }
    }
    return {
      ...col,
      recipeCount: count,
    };
  });
}
