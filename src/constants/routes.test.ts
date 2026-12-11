import { describe, expect, it } from 'vitest';
import {
  PRIMARY_NAV_DESTINATIONS,
  ROUTES,
  buildCookingStudioPath,
  buildRecipeDetailsPath,
  isValidCatalogueRecipeId,
  parseCookingStudioHandoffParams,
  parseServingsParam,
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
    expect(buildRecipeDetailsPath('cb-in-00001', { servings: 6 })).toBe(
      '/recipes/cb-in-00001?servings=6',
    );
    expect(buildCookingStudioPath('dal/tadka 1')).toBe('/recipes/dal%2Ftadka%201/cook');
    expect(buildCookingStudioPath('cb-in-00001', { servings: 8 })).toBe(
      '/recipes/cb-in-00001/cook?servings=8',
    );
    expect(buildCookingStudioPath('cb-in-00001', { sessionId: 'sess_abc-123' })).toBe(
      '/recipes/cb-in-00001/cook?sessionId=sess_abc-123',
    );
    // Resume sessionId takes precedence over servings when both are passed
    expect(buildCookingStudioPath('cb-in-00001', { sessionId: 'sess_1', servings: 4 })).toBe(
      '/recipes/cb-in-00001/cook?sessionId=sess_1',
    );
  });

  it('validates catalogue recipe ID format and parses servings strictly within 1..100 (S6-D2, S6-D7)', () => {
    expect(isValidCatalogueRecipeId('cb-in-00001')).toBe(true);
    expect(isValidCatalogueRecipeId('cb-in-14165')).toBe(true);
    expect(isValidCatalogueRecipeId('not-a-recipe')).toBe(false);
    expect(isValidCatalogueRecipeId('cb-in-12')).toBe(false);
    expect(isValidCatalogueRecipeId('')).toBe(false);

    expect(parseServingsParam('1', 4)).toBe(1);
    expect(parseServingsParam('100', 4)).toBe(100);
    expect(parseServingsParam('0', 4)).toBe(4);
    expect(parseServingsParam('101', 4)).toBe(4);
    expect(parseServingsParam('-2', 4)).toBe(4);
    expect(parseServingsParam('3.5', 4)).toBe(4);
    expect(parseServingsParam('abc', 4)).toBe(4);
    expect(parseServingsParam(null, 4)).toBe(4);
  });

  it('parses Cooking Studio handoff parameters gracefully including malformed inputs (S6-D10)', () => {
    expect(parseCookingStudioHandoffParams('?servings=6')).toEqual({
      mode: 'new',
      sessionId: null,
      servings: 6,
      hasInvalidSessionParam: false,
      hasInvalidServingsParam: false,
    });

    expect(parseCookingStudioHandoffParams('?sessionId=sess_123_abc')).toEqual({
      mode: 'resume',
      sessionId: 'sess_123_abc',
      servings: null,
      hasInvalidSessionParam: false,
      hasInvalidServingsParam: false,
    });

    expect(parseCookingStudioHandoffParams('?sessionId=bad/id!!&servings=999')).toEqual({
      mode: 'new',
      sessionId: null,
      servings: null,
      hasInvalidSessionParam: true,
      hasInvalidServingsParam: true,
    });
  });
});
