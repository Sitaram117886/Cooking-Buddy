export const ROUTES = {
  EXPLORE: '/',
  SEARCH: '/search',
  WHAT_CAN_I_COOK: '/what-can-i-cook',
  RECIPE_DETAILS: '/recipes/:recipeId',
  // Cooking Studio session route shape remains refinable in Stage 6/7.
  COOKING_STUDIO: '/recipes/:recipeId/cook',
  MEAL_PLANNER: '/meal-planner',
  COOKBOOK: '/cookbook',
  SHOPPING_LIST: '/shopping-list',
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

export function buildRecipeDetailsPath(recipeId: string): string {
  return `/recipes/${encodeURIComponent(recipeId)}`;
}

export function buildCookingStudioPath(recipeId: string): string {
  return `/recipes/${encodeURIComponent(recipeId)}/cook`;
}
