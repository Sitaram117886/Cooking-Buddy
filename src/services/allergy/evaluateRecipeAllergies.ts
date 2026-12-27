import type { AllergyPreferenceRecord, AllergySeverity } from '@/database';
import type {
  AllergenVerificationStatus,
  CatalogueAllergenEntry,
  CatalogueAllergenMappingsFile,
  CatalogueAllergensFile,
  FullCatalogueRecipe,
  UnresolvedAllergenPolicyNote,
} from '@/types/catalogue';

export type RecipeAllergyOverallStatus =
  'confirmed_conflict' | 'incomplete_info' | 'no_listed_conflict' | 'no_user_allergies';

export interface IngredientAllergenEvidence {
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly originalText: string;
  readonly allergenId: string;
  readonly allergenName: string;
  readonly verificationStatus: AllergenVerificationStatus;
  readonly basis: string;
  readonly evidenceNote: string;
}

export interface RecipeAllergenGroup {
  readonly allergenId: string;
  readonly allergenName: string;
  readonly description: string;
  readonly userMatched: boolean;
  readonly userSeverity: AllergySeverity | null;
  readonly userNotes: string | null;
  readonly verifiedIngredients: readonly IngredientAllergenEvidence[];
  readonly needsReviewIngredients: readonly IngredientAllergenEvidence[];
}

export interface IngredientAllergenCue {
  readonly allergenId: string;
  readonly allergenName: string;
  readonly verificationStatus: AllergenVerificationStatus;
  /** True when the allergen matches one of the user's saved active allergy preferences. */
  readonly matchesUserAllergy: boolean;
}

export interface DetailedRecipeAllergyEvaluation {
  readonly status: RecipeAllergyOverallStatus;
  readonly hasUserAllergies: boolean;
  readonly userAllergyCount: number;
  /** Confirmed user-allergy conflicts (`verificationStatus === 'verified'` ONLY per S6-D5). */
  readonly confirmedConflicts: readonly RecipeAllergenGroup[];
  /** Uncertain user-allergy warnings (`needs_review` / `unverified` — NEVER confirmed conflicts). */
  readonly incompleteWarnings: readonly RecipeAllergenGroup[];
  /** True when recipe itself carries unresolved or ambiguous ingredients. */
  readonly hasUnresolvedOrAmbiguousIngredients: boolean;
  /** Complete transparent inventory of all allergens mapped across this recipe's ingredients. */
  readonly allRecipeAllergens: readonly RecipeAllergenGroup[];
  /** Per-ingredient cues keyed by canonical `ingredientId` for inline row display (S6-D11). */
  readonly cuesByIngredientId: ReadonlyMap<string, readonly IngredientAllergenCue[]>;
  /** V1.0 coconut policy note when the recipe contains any coconut ingredient. */
  readonly coconutPolicyNote: {
    readonly policy: string;
    readonly matchedIngredientNames: readonly string[];
  } | null;
  /** Mandatory persistent cross-contamination disclaimer (Blueprint §14.3, S6-D5). */
  readonly safetyDisclaimer: string;
  /** Blueprint §14.3: Cooking Buddy never guarantees allergy safety. */
  readonly canGuaranteeSafety: false;
}

const DEFAULT_SAFETY_DISCLAIMER =
  'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.';

/**
 * Pure, deterministic per-ingredient allergen evaluator for Recipe Details (Blueprint §5.4, §14.3; S6-D5).
 *
 * Guarantees:
 * - `verified` mappings matched against active `allergyPreferences` -> `confirmedConflicts`.
 * - `needs_review` / `unverified` mappings -> `incompleteWarnings` (NEVER treated as confirmed conflicts).
 * - Disliked ingredients (D02) are strictly excluded from this service.
 * - `canGuaranteeSafety` is always literal `false`.
 */
export function evaluateRecipeAllergies(
  recipe: Pick<FullCatalogueRecipe, 'ingredients' | 'allergenInfo'>,
  activeUserAllergies: readonly AllergyPreferenceRecord[],
  allergensFile: CatalogueAllergensFile,
  allergenMappingsFile: CatalogueAllergenMappingsFile,
): DetailedRecipeAllergyEvaluation {
  const safetyDisclaimer =
    allergenMappingsFile.safetyDisclaimer ||
    allergensFile.safetyDisclaimer ||
    DEFAULT_SAFETY_DISCLAIMER;

  const allergenById = new Map<string, CatalogueAllergenEntry>(
    allergensFile.allergens.map((entry) => [entry.allergenId, entry]),
  );

  const userAllergyByAllergenId = new Map<string, AllergyPreferenceRecord>();
  for (const pref of activeUserAllergies) {
    if (pref.deletedAt === null) {
      userAllergyByAllergenId.set(pref.allergenId, pref);
    }
  }
  const hasUserAllergies = userAllergyByAllergenId.size > 0;

  // Index mappings by ingredientId
  const mappingsByIngredientId = new Map<
    string,
    Array<CatalogueAllergenMappingsFile['mappings'][number]>
  >();
  for (const mapping of allergenMappingsFile.mappings) {
    const list = mappingsByIngredientId.get(mapping.ingredientId) ?? [];
    list.push(mapping);
    mappingsByIngredientId.set(mapping.ingredientId, list);
  }

  // Track unique (allergenId, ingredientId, verificationStatus) to avoid duplicate rows
  // when a recipe lists the same canonical ingredient twice (e.g., Ghee for dough + frying).
  const groupAccumulator = new Map<
    string,
    {
      verified: IngredientAllergenEvidence[];
      needsReview: IngredientAllergenEvidence[];
      seenVerifiedIngs: Set<string>;
      seenNeedsReviewIngs: Set<string>;
    }
  >();

  const cuesMap = new Map<string, IngredientAllergenCue[]>();
  const seenCueKeys = new Set<string>();
  const recipeIngredientNameById = new Map<string, string>();

  const ensureGroup = (allergenId: string) => {
    let acc = groupAccumulator.get(allergenId);
    if (!acc) {
      acc = {
        verified: [],
        needsReview: [],
        seenVerifiedIngs: new Set<string>(),
        seenNeedsReviewIngs: new Set<string>(),
      };
      groupAccumulator.set(allergenId, acc);
    }
    return acc;
  };

  for (const ing of recipe.ingredients) {
    if (!ing.ingredientId) {
      continue;
    }
    if (!recipeIngredientNameById.has(ing.ingredientId)) {
      recipeIngredientNameById.set(ing.ingredientId, ing.displayName);
    }

    const mappings = mappingsByIngredientId.get(ing.ingredientId);
    if (!mappings || mappings.length === 0) {
      continue;
    }

    for (const mapping of mappings) {
      const allergenMeta = allergenById.get(mapping.allergenId);
      const allergenName = allergenMeta?.displayName ?? mapping.allergenId;
      const acc = ensureGroup(mapping.allergenId);

      const evidence: IngredientAllergenEvidence = {
        ingredientId: ing.ingredientId,
        ingredientName: ing.displayName,
        originalText: ing.originalText,
        allergenId: mapping.allergenId,
        allergenName,
        verificationStatus: mapping.verificationStatus,
        basis: mapping.basis,
        evidenceNote: mapping.evidenceNote,
      };

      if (mapping.verificationStatus === 'verified') {
        if (!acc.seenVerifiedIngs.has(ing.ingredientId)) {
          acc.seenVerifiedIngs.add(ing.ingredientId);
          acc.verified.push(evidence);
        }
      } else {
        // Both 'needs_review' and 'unverified' stay strictly in incomplete/uncertainty buckets
        if (!acc.seenNeedsReviewIngs.has(ing.ingredientId)) {
          acc.seenNeedsReviewIngs.add(ing.ingredientId);
          acc.needsReview.push(evidence);
        }
      }

      const cueKey = `${ing.ingredientId}::${mapping.allergenId}::${mapping.verificationStatus}`;
      if (!seenCueKeys.has(cueKey)) {
        seenCueKeys.add(cueKey);
        const cues = cuesMap.get(ing.ingredientId) ?? [];
        cues.push({
          allergenId: mapping.allergenId,
          allergenName,
          verificationStatus: mapping.verificationStatus,
          matchesUserAllergy: userAllergyByAllergenId.has(mapping.allergenId),
        });
        cuesMap.set(ing.ingredientId, cues);
      }
    }
  }

  // Also ensure any recipe-level allergenInfo IDs are represented defensively even if mapping file differed
  for (const verifiedId of recipe.allergenInfo.verifiedAllergenIds) {
    ensureGroup(verifiedId);
  }
  for (const reviewId of recipe.allergenInfo.needsReviewAllergenIds) {
    ensureGroup(reviewId);
  }

  const allRecipeAllergens: RecipeAllergenGroup[] = [];
  const confirmedConflicts: RecipeAllergenGroup[] = [];
  const incompleteWarnings: RecipeAllergenGroup[] = [];

  for (const [allergenId, acc] of groupAccumulator.entries()) {
    const meta = allergenById.get(allergenId);
    const userPref = userAllergyByAllergenId.get(allergenId);
    const group: RecipeAllergenGroup = {
      allergenId,
      allergenName: meta?.displayName ?? allergenId,
      description: meta?.description ?? '',
      userMatched: Boolean(userPref),
      userSeverity: userPref?.severity ?? null,
      userNotes: userPref?.notes ?? null,
      verifiedIngredients: acc.verified,
      needsReviewIngredients: acc.needsReview,
    };

    allRecipeAllergens.push(group);

    if (userPref) {
      const hasVerifiedSource =
        acc.verified.length > 0 || recipe.allergenInfo.verifiedAllergenIds.includes(allergenId);
      const hasNeedsReviewSource =
        acc.needsReview.length > 0 ||
        recipe.allergenInfo.needsReviewAllergenIds.includes(allergenId);

      if (hasVerifiedSource) {
        confirmedConflicts.push(group);
      }
      if (hasNeedsReviewSource) {
        incompleteWarnings.push(group);
      }
    }
  }

  const sortGroups = (a: RecipeAllergenGroup, b: RecipeAllergenGroup) =>
    a.allergenName.localeCompare(b.allergenName);
  allRecipeAllergens.sort(sortGroups);
  confirmedConflicts.sort(sortGroups);
  incompleteWarnings.sort(sortGroups);

  // Sort ingredient cues so user-matched verified conflicts appear first
  for (const cues of cuesMap.values()) {
    cues.sort((a, b) => {
      if (a.matchesUserAllergy !== b.matchesUserAllergy) {
        return a.matchesUserAllergy ? -1 : 1;
      }
      if (a.verificationStatus !== b.verificationStatus) {
        return a.verificationStatus === 'verified' ? -1 : 1;
      }
      return a.allergenName.localeCompare(b.allergenName);
    });
  }

  // Detect V1.0 coconut policy note when applicable
  let coconutPolicyNote: DetailedRecipeAllergyEvaluation['coconutPolicyNote'] = null;
  const coconutNoteEntry: UnresolvedAllergenPolicyNote | undefined =
    allergenMappingsFile.unresolvedAllergenPolicyNotes.find(
      (note) => note.topic === 'coconut_allergen_classification',
    );
  if (coconutNoteEntry) {
    const matchedNames: string[] = [];
    for (const id of coconutNoteEntry.affectedIngredientIds) {
      const name = recipeIngredientNameById.get(id);
      if (name) {
        matchedNames.push(name);
      }
    }
    if (matchedNames.length > 0) {
      coconutPolicyNote = {
        policy: coconutNoteEntry.policy,
        matchedIngredientNames: matchedNames,
      };
    }
  }

  let status: RecipeAllergyOverallStatus;
  if (!hasUserAllergies) {
    status = 'no_user_allergies';
  } else if (confirmedConflicts.length > 0) {
    status = 'confirmed_conflict';
  } else if (
    incompleteWarnings.length > 0 ||
    recipe.allergenInfo.hasUnresolvedOrAmbiguousIngredients
  ) {
    status = 'incomplete_info';
  } else {
    status = 'no_listed_conflict';
  }

  return {
    status,
    hasUserAllergies,
    userAllergyCount: userAllergyByAllergenId.size,
    confirmedConflicts,
    incompleteWarnings,
    hasUnresolvedOrAmbiguousIngredients: recipe.allergenInfo.hasUnresolvedOrAmbiguousIngredients,
    allRecipeAllergens,
    cuesByIngredientId: cuesMap,
    coconutPolicyNote,
    safetyDisclaimer,
    canGuaranteeSafety: false,
  };
}
