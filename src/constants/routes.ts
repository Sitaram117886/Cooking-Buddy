export const ROUTES = {
  EXPLORE: '/',
  SEARCH: '/search',
  WHAT_CAN_I_COOK: '/what-can-i-cook',
  RECIPE_DETAILS: '/recipes/:recipeId',
  // Cooking Studio session route shape remains refinable in Stage 6/7.
  COOKING_STUDIO: '/recipes/:recipeId/cook',
  MEAL_PLANNER: '/meal-planner',
  COOKBOOK: '/cookbook',
  COOKBOOK_COLLECTION: '/cookbook/collections/:collectionId',
  MY_RECIPE_NEW: '/cookbook/my-recipes/new',
  MY_RECIPE_DETAIL: '/cookbook/my-recipes/:recipeId',
  MY_RECIPE_EDIT: '/cookbook/my-recipes/:recipeId/edit',
  SHOPPING_LIST: '/shopping-list',
  SHOPPING_LIST_DETAIL: '/shopping-list/:listId',
  SETTINGS: '/settings',
  SETTINGS_PREFERENCES: '/settings/preferences',
  SETTINGS_ALLERGIES: '/settings/allergies',
  SETTINGS_NOTIFICATIONS: '/settings/notifications',
  SETTINGS_DATA: '/settings/data',
  SETTINGS_ABOUT: '/settings/about',
} as const;

export type AppRoutePath = (typeof ROUTES)[keyof typeof ROUTES];

export interface PrimaryNavDestination {
  readonly id: 'explore' | 'what-can-i-cook' | 'meal-planner' | 'cookbook' | 'shopping-list';
  readonly label: string;
  readonly path: AppRoutePath;
}

// Locked in Blueprint §3: five primary destinations, no separate Home tab.
export const PRIMARY_NAV_DESTINATIONS: readonly PrimaryNavDestination[] = [
  { id: 'explore', label: 'Explore', path: ROUTES.EXPLORE },
  { id: 'what-can-i-cook', label: 'What Can I Cook?', path: ROUTES.WHAT_CAN_I_COOK },
  { id: 'meal-planner', label: 'Meal Planner', path: ROUTES.MEAL_PLANNER },
  { id: 'cookbook', label: 'My Cookbook', path: ROUTES.COOKBOOK },
  { id: 'shopping-list', label: 'Shopping List', path: ROUTES.SHOPPING_LIST },
] as const;

export const CATALOGUE_RECIPE_ID_PATTERN = /^cb-in-\d{5,}$/;
export const PERSONAL_RECIPE_ID_PATTERN = /^myrec_[a-zA-Z0-9_-]+$/;

export function isValidCatalogueRecipeId(recipeId: string): boolean {
  return CATALOGUE_RECIPE_ID_PATTERN.test(recipeId.trim());
}

export function isPersonalRecipeId(recipeId: string): boolean {
  return PERSONAL_RECIPE_ID_PATTERN.test(recipeId.trim());
}

/**
 * Parses an incoming `?servings=N` query parameter strictly as an integer in `1..100` (S6-D2).
 * Invalid, non-integer, out-of-range, or empty inputs safely fall back to `fallbackServings`.
 */
export function parseServingsParam(
  rawValue: string | null | undefined,
  fallbackServings: number,
): number {
  if (!rawValue) {
    return fallbackServings;
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return fallbackServings;
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) {
    return fallbackServings;
  }
  return parsed;
}

export interface CookingStudioPathOptions {
  readonly servings?: number;
  readonly sessionId?: string;
}

export interface CookingStudioHandoffParams {
  readonly mode: 'resume' | 'new';
  readonly sessionId: string | null;
  readonly servings: number | null;
  readonly hasInvalidSessionParam: boolean;
  readonly hasInvalidServingsParam: boolean;
}

export type CookbookTabId =
  'collections' | 'my-recipes' | 'favourites' | 'notes' | 'ratings' | 'history';

/** MR-D9: My Recipes is the second My Cookbook tab; Collections remains the default tab. */
export const COOKBOOK_TAB_IDS: readonly CookbookTabId[] = [
  'collections',
  'my-recipes',
  'favourites',
  'notes',
  'ratings',
  'history',
] as const;

const COOKBOOK_TAB_SET = new Set<string>(COOKBOOK_TAB_IDS);

/** Parses `?tab=...` on `/cookbook`, resolving missing or invalid values cleanly to `collections` (S8-D1). */
export function parseCookbookTabParam(rawValue: string | null | undefined): CookbookTabId {
  if (!rawValue) {
    return 'collections';
  }
  const normalized = rawValue.trim().toLowerCase();
  return COOKBOOK_TAB_SET.has(normalized) ? (normalized as CookbookTabId) : 'collections';
}

export function buildCookbookPath(tab?: CookbookTabId): string {
  if (!tab || tab === 'collections') {
    return ROUTES.COOKBOOK;
  }
  return `${ROUTES.COOKBOOK}?tab=${tab}`;
}

export function buildCookbookCollectionPath(collectionId: string): string {
  return `/cookbook/collections/${encodeURIComponent(collectionId)}`;
}

export function buildMyRecipeDetailPath(
  recipeId: string,
  options?: { readonly servings?: number },
): string {
  const base = `/cookbook/my-recipes/${encodeURIComponent(recipeId)}`;
  if (
    options?.servings !== undefined &&
    Number.isInteger(options.servings) &&
    options.servings >= 1 &&
    options.servings <= 100
  ) {
    return `${base}?servings=${options.servings}`;
  }
  return base;
}

export function buildMyRecipeEditPath(recipeId: string): string {
  return `/cookbook/my-recipes/${encodeURIComponent(recipeId)}/edit`;
}

/** Routes personal recipes (`myrec_*`) to `/cookbook/my-recipes/:recipeId` and curated recipes to `/recipes/:recipeId`. */
export function resolveRecipeDetailPath(
  recipeId: string,
  options?: { readonly servings?: number },
): string {
  if (isPersonalRecipeId(recipeId)) {
    return buildMyRecipeDetailPath(recipeId, options);
  }
  return buildRecipeDetailsPath(recipeId, options);
}

export function buildShoppingListDetailPath(listId: string): string {
  return `/shopping-list/${encodeURIComponent(listId)}`;
}

export function buildRecipeDetailsPath(
  recipeId: string,
  options?: { readonly servings?: number },
): string {
  const base = `/recipes/${encodeURIComponent(recipeId)}`;
  if (
    options?.servings !== undefined &&
    Number.isInteger(options.servings) &&
    options.servings >= 1 &&
    options.servings <= 100
  ) {
    return `${base}?servings=${options.servings}`;
  }
  return base;
}

/**
 * Builds the Cooking Studio route handoff path (S6-D10):
 * - Resume existing session: `/recipes/:recipeId/cook?sessionId=...`
 * - Start new session with servings: `/recipes/:recipeId/cook?servings=N`
 */
export function buildCookingStudioPath(
  recipeId: string,
  options?: CookingStudioPathOptions,
): string {
  const base = `/recipes/${encodeURIComponent(recipeId)}/cook`;
  const trimmedSessionId = options?.sessionId?.trim();
  if (trimmedSessionId) {
    return `${base}?sessionId=${encodeURIComponent(trimmedSessionId)}`;
  }
  if (
    options?.servings !== undefined &&
    Number.isInteger(options.servings) &&
    options.servings >= 1 &&
    options.servings <= 100
  ) {
    return `${base}?servings=${options.servings}`;
  }
  return base;
}

/**
 * Pure parser for Cooking Studio handoff query parameters (S6-D10).
 * Validates `?sessionId` and `?servings` gracefully without throwing on malformed input.
 */
export function parseCookingStudioHandoffParams(
  search: string | URLSearchParams,
): CookingStudioHandoffParams {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;

  const rawSession = params.get('sessionId');
  const rawServings = params.get('servings');

  let sessionId: string | null = null;
  let hasInvalidSessionParam = false;
  if (rawSession !== null) {
    const trimmed = rawSession.trim();
    if (trimmed.length >= 1 && trimmed.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(trimmed)) {
      sessionId = trimmed;
    } else {
      hasInvalidSessionParam = true;
    }
  }

  let servings: number | null = null;
  let hasInvalidServingsParam = false;
  if (rawServings !== null) {
    const trimmed = rawServings.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 100) {
        servings = parsed;
      } else {
        hasInvalidServingsParam = true;
      }
    } else {
      hasInvalidServingsParam = true;
    }
  }

  return {
    mode: sessionId !== null ? 'resume' : 'new',
    sessionId,
    servings,
    hasInvalidSessionParam,
    hasInvalidServingsParam,
  };
}
