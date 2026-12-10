import { describe, expect, it } from 'vitest';
import {
  PRIMARY_NAV_DESTINATIONS,
  ROUTES,
  buildCookingStudioPath,
  buildRecipeDetailsPath,
} from './routes';

describe('routes', () => {
  it('defines exactly five approved primary destinations starting with Explore', () => {
    expect(PRIMARY_NAV_DESTINATIONS).toHaveLength(5);
    expect(PRIMARY_NAV_DESTINATIONS.map((item) => item.label)).toEqual([
      'Explore',
      'What Can I Cook?',
      'Meal Planner',
      'My Cookbook',
      'Shopping List',
    ]);
    expect(PRIMARY_NAV_DESTINATIONS[0]?.path).toBe(ROUTES.EXPLORE);
    expect(ROUTES.EXPLORE).toBe('/');
  });

  it('encodes recipe IDs safely in dynamic route builders', () => {
    expect(buildRecipeDetailsPath('dal-tadka-001')).toBe('/recipes/dal-tadka-001');
    expect(buildCookingStudioPath('dal/tadka 1')).toBe('/recipes/dal%2Ftadka%201/cook');
  });
});
