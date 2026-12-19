import { cookingSessionRecipeSnapshotSchema } from '@/database/schemas';
import type {
  AllergyPreferenceRecord,
  CookingSessionRecipeSnapshot,
  PersonalRecipeRecord,
  SnapshotIngredient,
  SnapshotIngredientAllergenMatch,
  SnapshotStep,
  SnapshotTask,
} from '@/database/types';
import type {
  DetailedRecipeAllergyEvaluation,
  IngredientAllergenCue,
  IngredientAllergenEvidence,
  RecipeAllergenGroup,
  RecipeAllergyOverallStatus,
} from '@/services/allergy/evaluateRecipeAllergies';
import type {
  CatalogueAllergenMappingsFile,
  CatalogueAllergensFile,
  CatalogueIngredientDictionary,
  FullCatalogueRecipe,
} from '@/types/catalogue';
import { validateSnapshotSteps } from './instructionEngine';

const DEFAULT_SAFETY_DISCLAIMER =
  'Allergy information is based on listed ingredients only and cannot guarantee allergy safety. Cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out.';

const DEFAULT_COCONUT_POLICY =
  'Coconut is tracked distinctly in V1.0 and is not classified as a tree nut. Verify individual medical guidance and product labels if you have a coconut sensitivity.';

export interface BuildRecipeSnapshotParams {
  recipe: FullCatalogueRecipe;
  catalogueVersion: string;
  selectedServings: number;
  dictionary?: CatalogueIngredientDictionary;
  allergensFile?: CatalogueAllergensFile;
  allergenMappingsFile?: CatalogueAllergenMappingsFile;
}

export interface BuildPersonalRecipeSnapshotParams {
  recipe: PersonalRecipeRecord;
  selectedServings: number;
}

export type StoredSnapshotValidationResult =
  | { readonly valid: true; readonly snapshot: CookingSessionRecipeSnapshot }
  | { readonly valid: false; readonly issues: readonly string[] };

function isCoconutIngredient(
  ingredientId: string | null,
  normalizedName: string | undefined,
  displayName: string,
): boolean {
  if (ingredientId && ingredientId.startsWith('ing-coconut')) {
    return true;
  }
  const text = (normalizedName ?? displayName).toLowerCase();
  return text.includes('coconut');
}

function normalizePositiveDuration(durationSeconds: number | null): number | null {
  if (durationSeconds === null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }
  return Math.round(durationSeconds);
}

/**
 * Builds a deep-cloned, immutable, self-contained Cooking Studio recipe snapshot (D14, S7-D6).
 * Populates the five approved optional v1 metadata fields without requiring a Dexie migration.
 */
export function buildRecipeSnapshot(
  params: BuildRecipeSnapshotParams,
): CookingSessionRecipeSnapshot {
  const {
    recipe,
    catalogueVersion,
    selectedServings,
    dictionary,
    allergensFile,
    allergenMappingsFile,
  } = params;

  const dictionaryById = new Map(
    (dictionary?.ingredients ?? []).map((entry) => [entry.ingredientId, entry]),
  );
  const allergenNameById = new Map(
    (allergensFile?.allergens ?? []).map((entry) => [entry.allergenId, entry.displayName]),
  );
  const mappingsByIngredientId = new Map<
    string,
    Array<CatalogueAllergenMappingsFile['mappings'][number]>
  >();
  for (const mapping of allergenMappingsFile?.mappings ?? []) {
    const existing = mappingsByIngredientId.get(mapping.ingredientId) ?? [];
    existing.push(mapping);
    mappingsByIngredientId.set(mapping.ingredientId, existing);
  }

  let hasCoconutIngredient = false;
  const ingredients: SnapshotIngredient[] = recipe.ingredients.map((ing) => {
    const dictEntry = ing.ingredientId ? dictionaryById.get(ing.ingredientId) : undefined;
    const normalizedName =
      ing.normalizedName ||
      dictEntry?.normalizedName ||
      ing.displayName.trim().toLowerCase() ||
      undefined;
    const categoryId = ing.categoryId ?? dictEntry?.categoryId ?? null;

    if (isCoconutIngredient(ing.ingredientId, normalizedName, ing.displayName)) {
      hasCoconutIngredient = true;
    }

    const rawMappings = ing.ingredientId ? mappingsByIngredientId.get(ing.ingredientId) : undefined;
    const allergenMatches: SnapshotIngredientAllergenMatch[] | undefined =
      rawMappings && rawMappings.length > 0
        ? rawMappings.map((m) => ({
            allergenId: m.allergenId,
            allergenName: allergenNameById.get(m.allergenId) ?? m.allergenId,
            verificationStatus: m.verificationStatus,
            basis: m.basis,
            evidenceNote: m.evidenceNote,
          }))
        : undefined;

    return {
      position: ing.position,
      ingredientId: ing.ingredientId,
      displayName: ing.displayName,
      originalText: ing.originalText,
      quantity: ing.quantity,
      quantityMax: ing.quantityMax,
      unit: ing.unit,
      unitNormalized: ing.unitNormalized,
      quantityType: ing.quantityType,
      prepNote: ing.prepNote,
      role: ing.role,
      categoryId,
      normalizedName,
      ...(allergenMatches ? { allergenMatches } : {}),
    };
  });

  const steps: SnapshotStep[] = recipe.steps.map((step) => {
    const normalizedDuration = normalizePositiveDuration(step.durationSeconds);
    return {
      stepId: step.stepId,
      order: step.order,
      text: step.text,
      durationSeconds: normalizedDuration,
      durationSource: normalizedDuration !== null ? step.durationSource : 'unspecified',
    };
  });

  const orderedSteps = validateSnapshotSteps(steps);

  // V1 instruction-driven model: 1:1 flat zero-dependency execution units mirroring recipe.steps[]
  // (satisfies Dexie v1 snapshot schema without DAG dependency inference or stopwatch flags).
  const tasks: SnapshotTask[] = orderedSteps.map((step) => ({
    taskId: step.stepId,
    title: `Step ${step.order}`,
    stepId: step.stepId,
    stepIds: [step.stepId],
    order: step.order,
    dependsOn: [],
    durationSeconds: null,
    durationSource: 'unspecified',
  }));

  const rawSourceName = (recipe.source.RecipeName ?? '').trim();
  const originalRecipeName =
    rawSourceName.length > 0 && rawSourceName !== recipe.name.trim() ? rawSourceName : null;

  const collectedWarnings: string[] = [];
  const collectedTips: string[] = [];
  for (const step of recipe.steps) {
    for (const warning of step.warnings ?? []) {
      if (!collectedWarnings.includes(warning)) {
        collectedWarnings.push(warning);
      }
    }
    for (const tip of step.tips ?? []) {
      if (!collectedTips.includes(tip)) {
        collectedTips.push(tip);
      }
    }
  }

  const rawOriginal = recipe.source.Instructions ?? '';
  const rawTranslated =
    (recipe.source.TranslatedInstructions ?? '').trim() ||
    recipe.steps.map((s) => s.text).join('\n');

  const candidate: CookingSessionRecipeSnapshot = {
    snapshotVersion: 1,
    catalogueVersion,
    recipeId: recipe.recipeId,
    name: recipe.name,
    originalRecipeName,
    description: recipe.description,
    cuisineDisplay: recipe.cuisine.displayLabel,
    courseDisplay: recipe.course.displayLabel,
    baseServings: recipe.servings,
    selectedServings,
    ingredients,
    allergenInfo: {
      verifiedAllergenIds: [...recipe.allergenInfo.verifiedAllergenIds],
      needsReviewAllergenIds: [...recipe.allergenInfo.needsReviewAllergenIds],
      hasUnresolvedOrAmbiguousIngredients: recipe.allergenInfo.hasUnresolvedOrAmbiguousIngredients,
      canGuaranteeAllergySafety: false,
    },
    hasCoconutIngredient,
    sourceInstructions: {
      rawOriginal,
      rawTranslated,
    },
    steps: orderedSteps,
    tasks,
    warnings: collectedWarnings,
    tips: collectedTips,
  };

  const parsed = cookingSessionRecipeSnapshotSchema.parse(structuredClone(candidate));
  return parsed;
}

/**
 * Builds a deep-cloned, immutable, self-contained Cooking Studio recipe snapshot from a
 * user-created `PersonalRecipeRecord` (Blueprint §5.5, §8, MR-D6, MR-D7).
 * - Uses 1-based `position` on `SnapshotIngredient` to satisfy `snapshotIngredientSchema`.
 * - Preserves free-text `rawQuantityText` without automatic numeric scaling (MR-D6).
 * - Sets `hasUnresolvedOrAmbiguousIngredients: true` and `canGuaranteeAllergySafety: false`
 *   because personal ingredients are free-text and not allergen-mapped.
 */
export function buildPersonalRecipeSnapshot(
  params: BuildPersonalRecipeSnapshotParams,
): CookingSessionRecipeSnapshot {
  const { recipe, selectedServings } = params;

  const sortedIngredients = [...recipe.ingredients].sort((a, b) => a.position - b.position);
  let hasCoconutIngredient = false;

  const ingredients: SnapshotIngredient[] = sortedIngredients.map((ing, index) => {
    const trimmedName = ing.name.trim();
    const trimmedQty = ing.quantity ? ing.quantity.trim() : null;
    const normalizedName = trimmedName.toLowerCase();

    if (isCoconutIngredient(null, normalizedName, trimmedName)) {
      hasCoconutIngredient = true;
    }

    return {
      position: index + 1,
      ingredientId: null,
      displayName: trimmedName,
      originalText: trimmedQty ? `${trimmedQty} ${trimmedName}` : trimmedName,
      quantity: null,
      quantityMax: null,
      unit: null,
      unitNormalized: null,
      quantityType: 'unspecified',
      rawQuantityText: trimmedQty,
      prepNote: null,
      role: 'essential',
      categoryId: null,
      normalizedName,
    };
  });

  const sortedSteps = [...recipe.steps].sort((a, b) => a.order - b.order);
  const steps: SnapshotStep[] = sortedSteps.map((step, index) => ({
    stepId: step.stepId,
    order: index + 1,
    text: step.text.trim(),
    durationSeconds: null,
    durationSource: 'unspecified',
  }));

  const orderedSteps = validateSnapshotSteps(steps);
  const tasks: SnapshotTask[] = orderedSteps.map((step) => ({
    taskId: step.stepId,
    title: `Step ${step.order}`,
    stepId: step.stepId,
    stepIds: [step.stepId],
    order: step.order,
    dependsOn: [],
    durationSeconds: null,
    durationSource: 'unspecified',
  }));

  const rawInstructions = orderedSteps.map((s) => `${s.order}. ${s.text}`).join('\n');

  const candidate: CookingSessionRecipeSnapshot = {
    snapshotVersion: 1,
    catalogueVersion: 'personal-v1',
    recipeId: recipe.recipeId,
    name: recipe.name.trim(),
    originalRecipeName: null,
    description: recipe.description,
    cuisineDisplay: 'Personal Recipe',
    courseDisplay: 'My Recipes',
    baseServings: recipe.servings,
    selectedServings,
    ingredients,
    allergenInfo: {
      verifiedAllergenIds: [],
      needsReviewAllergenIds: [],
      hasUnresolvedOrAmbiguousIngredients: true,
      canGuaranteeAllergySafety: false,
    },
    hasCoconutIngredient,
    sourceInstructions: {
      rawOriginal: rawInstructions,
      rawTranslated: rawInstructions,
    },
    steps: orderedSteps,
    tasks,
    warnings: [],
    tips: [],
  };

  return cookingSessionRecipeSnapshotSchema.parse(structuredClone(candidate));
}

/**
 * Validates a persisted snapshot (supporting both legacy v1 without optional S7-D6 metadata
 * and enhanced v1 with optional metadata), plus DAG acyclicity. Never throws.
 */
export function validateStoredSessionSnapshot(snapshot: unknown): StoredSnapshotValidationResult {
  const parsed = cookingSessionRecipeSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    return {
      valid: false,
      issues: parsed.error.issues.map(
        (issue) => `${issue.path.join('.') || 'recipeSnapshot'}: ${issue.message}`,
      ),
    };
  }

  try {
    validateSnapshotSteps(parsed.data.steps);
  } catch (error) {
    return {
      valid: false,
      issues: [error instanceof Error ? error.message : 'Invalid recipe instruction steps'],
    };
  }

  return {
    valid: true,
    snapshot: parsed.data,
  };
}

/**
 * Evaluates allergies purely from an immutable `CookingSessionRecipeSnapshot` + active user
 * `allergyPreferences` without ever depending on live catalogue files (D14, S7-D6).
 * Gracefully supports both enhanced v1 snapshots (with per-ingredient `allergenMatches` and
 * `hasCoconutIngredient`) and legacy v1 snapshots (falling back to `snapshot.allergenInfo`
 * and ingredient display names).
 */
export function evaluateSnapshotAllergies(
  snapshot: CookingSessionRecipeSnapshot,
  activeUserAllergies: readonly AllergyPreferenceRecord[],
  allergensFile?: CatalogueAllergensFile,
): DetailedRecipeAllergyEvaluation {
  const allergenById = new Map(
    (allergensFile?.allergens ?? []).map((entry) => [entry.allergenId, entry]),
  );
  const userAllergyByAllergenId = new Map<string, AllergyPreferenceRecord>();
  for (const pref of activeUserAllergies) {
    if (pref.deletedAt === null) {
      userAllergyByAllergenId.set(pref.allergenId, pref);
    }
  }
  const hasUserAllergies = userAllergyByAllergenId.size > 0;

  const groupAccumulator = new Map<
    string,
    {
      allergenName: string;
      description: string;
      verified: IngredientAllergenEvidence[];
      needsReview: IngredientAllergenEvidence[];
      seenVerified: Set<string>;
      seenNeedsReview: Set<string>;
    }
  >();

  const ensureGroup = (allergenId: string, fallbackName?: string) => {
    let acc = groupAccumulator.get(allergenId);
    if (!acc) {
      const meta = allergenById.get(allergenId);
      acc = {
        allergenName: meta?.displayName ?? fallbackName ?? allergenId,
        description: meta?.description ?? '',
        verified: [],
        needsReview: [],
        seenVerified: new Set<string>(),
        seenNeedsReview: new Set<string>(),
      };
      groupAccumulator.set(allergenId, acc);
    }
    return acc;
  };

  const cuesMap = new Map<string, IngredientAllergenCue[]>();
  const seenCueKeys = new Set<string>();
  const coconutNames: string[] = [];
  let hasPerIngredientMatches = false;

  for (const ing of snapshot.ingredients) {
    if (isCoconutIngredient(ing.ingredientId, ing.normalizedName, ing.displayName)) {
      if (!coconutNames.includes(ing.displayName)) {
        coconutNames.push(ing.displayName);
      }
    }

    if (!ing.allergenMatches || ing.allergenMatches.length === 0) {
      continue;
    }
    hasPerIngredientMatches = true;

    for (const match of ing.allergenMatches) {
      const group = ensureGroup(match.allergenId, match.allergenName);
      const key = ing.ingredientId ?? `pos:${ing.position}`;
      const evidence: IngredientAllergenEvidence = {
        ingredientId: ing.ingredientId ?? key,
        ingredientName: ing.displayName,
        originalText: ing.originalText,
        allergenId: match.allergenId,
        allergenName: group.allergenName,
        verificationStatus: match.verificationStatus,
        basis: match.basis ?? 'Snapshot allergen record',
        evidenceNote: match.evidenceNote ?? '',
      };

      if (match.verificationStatus === 'verified') {
        if (!group.seenVerified.has(key)) {
          group.seenVerified.add(key);
          group.verified.push(evidence);
        }
      } else if (!group.seenNeedsReview.has(key)) {
        group.seenNeedsReview.add(key);
        group.needsReview.push(evidence);
      }

      if (ing.ingredientId) {
        const cueKey = `${ing.ingredientId}::${match.allergenId}::${match.verificationStatus}`;
        if (!seenCueKeys.has(cueKey)) {
          seenCueKeys.add(cueKey);
          const list = cuesMap.get(ing.ingredientId) ?? [];
          list.push({
            allergenId: match.allergenId,
            allergenName: group.allergenName,
            verificationStatus: match.verificationStatus,
            matchesUserAllergy: userAllergyByAllergenId.has(match.allergenId),
          });
          cuesMap.set(ing.ingredientId, list);
        }
      }
    }
  }

  // Fallback for legacy v1 snapshots without per-ingredient `allergenMatches` (S7-D6).
  if (!hasPerIngredientMatches) {
    for (const allergenId of snapshot.allergenInfo.verifiedAllergenIds) {
      const group = ensureGroup(allergenId);
      group.verified.push({
        ingredientId: `snapshot:${allergenId}`,
        ingredientName: 'Listed recipe ingredient',
        originalText: 'Captured in session snapshot',
        allergenId,
        allergenName: group.allergenName,
        verificationStatus: 'verified',
        basis: 'Session snapshot allergen summary',
        evidenceNote: '',
      });
    }
    for (const allergenId of snapshot.allergenInfo.needsReviewAllergenIds) {
      const group = ensureGroup(allergenId);
      group.needsReview.push({
        ingredientId: `snapshot:${allergenId}`,
        ingredientName: 'Listed recipe ingredient',
        originalText: 'Captured in session snapshot',
        allergenId,
        allergenName: group.allergenName,
        verificationStatus: 'needs_review',
        basis: 'Session snapshot allergen summary',
        evidenceNote: 'Verify product labels.',
      });
    }
  }

  const allRecipeAllergens: RecipeAllergenGroup[] = [...groupAccumulator.entries()]
    .map(([allergenId, acc]) => {
      const userPref = userAllergyByAllergenId.get(allergenId);
      return {
        allergenId,
        allergenName: acc.allergenName,
        description: acc.description,
        userMatched: userPref !== undefined,
        userSeverity: userPref?.severity ?? null,
        userNotes: userPref?.notes ?? null,
        verifiedIngredients: acc.verified,
        needsReviewIngredients: acc.needsReview,
      };
    })
    .sort((a, b) => a.allergenName.localeCompare(b.allergenName));

  const confirmedConflicts = allRecipeAllergens.filter(
    (group) => group.userMatched && group.verifiedIngredients.length > 0,
  );
  const incompleteWarnings = allRecipeAllergens.filter(
    (group) => group.userMatched && group.needsReviewIngredients.length > 0,
  );

  let status: RecipeAllergyOverallStatus;
  if (!hasUserAllergies) {
    status = 'no_user_allergies';
  } else if (confirmedConflicts.length > 0) {
    status = 'confirmed_conflict';
  } else if (
    incompleteWarnings.length > 0 ||
    snapshot.allergenInfo.hasUnresolvedOrAmbiguousIngredients
  ) {
    status = 'incomplete_info';
  } else {
    status = 'no_listed_conflict';
  }

  const hasCoconut = snapshot.hasCoconutIngredient ?? coconutNames.length > 0;
  const coconutPolicyNote = hasCoconut
    ? {
        policy: DEFAULT_COCONUT_POLICY,
        matchedIngredientNames: coconutNames.length > 0 ? coconutNames : ['Coconut'],
      }
    : null;

  return {
    status,
    hasUserAllergies,
    userAllergyCount: userAllergyByAllergenId.size,
    confirmedConflicts,
    incompleteWarnings,
    hasUnresolvedOrAmbiguousIngredients: snapshot.allergenInfo.hasUnresolvedOrAmbiguousIngredients,
    allRecipeAllergens,
    cuesByIngredientId: cuesMap,
    coconutPolicyNote,
    safetyDisclaimer: allergensFile?.safetyDisclaimer || DEFAULT_SAFETY_DISCLAIMER,
    canGuaranteeSafety: false,
  };
}
