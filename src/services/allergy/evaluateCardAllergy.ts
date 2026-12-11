import type { RecipeCardAllergyIndicator } from '@/components/recipe';
import type { AllergyPreferenceRecord } from '@/database';

export interface RecipeAllergenSummaryInput {
  readonly verifiedAllergenIds: readonly string[];
  readonly needsReviewAllergenIds: readonly string[];
  readonly hasUnresolvedOrAmbiguousIngredients: boolean;
}

export interface CardAllergyEvaluation {
  readonly status: RecipeCardAllergyIndicator;
  readonly matchedConflictIds: readonly string[];
  readonly matchedIncompleteIds: readonly string[];
  readonly label: string | undefined;
  /** Blueprint §14.3: Cooking Buddy never guarantees allergy safety. */
  readonly canGuaranteeSafety: false;
}

/**
 * Evaluates card-level allergy display state from a recipe's allergen summary
 * and the user's locally saved active allergy preferences (Blueprint §6.3, §14.3).
 *
 * Priority: confirmed `conflict` > `incomplete` > `none` (never claims "allergy-safe").
 */
export function evaluateCardAllergy(
  recipe: RecipeAllergenSummaryInput,
  activeUserAllergies: readonly AllergyPreferenceRecord[],
  allergenDisplayNames?: ReadonlyMap<string, string>,
): CardAllergyEvaluation {
  if (activeUserAllergies.length === 0) {
    return {
      status: 'none',
      matchedConflictIds: [],
      matchedIncompleteIds: [],
      label: undefined,
      canGuaranteeSafety: false,
    };
  }

  const userAllergenIds = new Set(
    activeUserAllergies.filter((a) => a.deletedAt === null).map((a) => a.allergenId),
  );
  if (userAllergenIds.size === 0) {
    return {
      status: 'none',
      matchedConflictIds: [],
      matchedIncompleteIds: [],
      label: undefined,
      canGuaranteeSafety: false,
    };
  }

  const matchedConflictIds = recipe.verifiedAllergenIds.filter((id) => userAllergenIds.has(id));
  const matchedIncompleteIds = recipe.needsReviewAllergenIds.filter((id) =>
    userAllergenIds.has(id),
  );

  if (matchedConflictIds.length > 0) {
    const names = matchedConflictIds
      .map((id) => allergenDisplayNames?.get(id))
      .filter((name): name is string => Boolean(name));
    const label =
      names.length === 1
        ? `Contains ${names[0]}`
        : names.length > 1
          ? `Contains ${names.length} listed allergens`
          : 'Allergy conflict';

    return {
      status: 'conflict',
      matchedConflictIds,
      matchedIncompleteIds,
      label,
      canGuaranteeSafety: false,
    };
  }

  if (matchedIncompleteIds.length > 0 || recipe.hasUnresolvedOrAmbiguousIngredients) {
    const names = matchedIncompleteIds
      .map((id) => allergenDisplayNames?.get(id))
      .filter((name): name is string => Boolean(name));
    const label = names.length === 1 ? `Check ${names[0]} (unverified)` : 'Allergy info incomplete';

    return {
      status: 'incomplete',
      matchedConflictIds: [],
      matchedIncompleteIds,
      label,
      canGuaranteeSafety: false,
    };
  }

  return {
    status: 'none',
    matchedConflictIds: [],
    matchedIncompleteIds: [],
    label: undefined,
    canGuaranteeSafety: false,
  };
}
