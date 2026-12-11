import { useMemo } from 'react';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import type {
  AllergyPreferenceRecord,
  DislikedIngredientEntry,
  PreferencesRecord,
} from '@/database';

export interface DiscoveryContextState {
  readonly isReady: boolean;
  readonly preferences: PreferencesRecord | null;
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly dislikedIngredients: readonly DislikedIngredientEntry[];
  readonly preferredCuisines: readonly string[];
  /** True when user has saved at least one D04-applicable Search filter preference. */
  readonly hasApplicableSearchPreferences: boolean;
}

/**
 * Exposes locally stored cooking preferences (D04), disliked ingredients (D02),
 * and allergy preferences (§14.3) initialized once via DatabaseProvider.
 */
export function useDiscoveryContext(): DiscoveryContextState {
  const { isReady, preferences, allergies } = useDatabaseContext();

  return useMemo(() => {
    const preferredCuisines = preferences?.preferredCuisines ?? [];
    const dislikedIngredients = preferences?.dislikedIngredients ?? [];
    const hasApplicableSearchPreferences = Boolean(
      preferences &&
      (preferences.preferredCuisines.length > 0 ||
        preferences.preferredDifficulty !== 'any' ||
        preferences.cookingTimePreference !== 'any'),
    );

    return {
      isReady,
      preferences,
      allergies,
      dislikedIngredients,
      preferredCuisines,
      hasApplicableSearchPreferences,
    };
  }, [isReady, preferences, allergies]);
}
