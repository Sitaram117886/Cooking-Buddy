import type { DislikedIngredientEntry } from '@/database';
import { normalizeSearchText } from '@/services/search/normalizeQuery';
import type {
  CatalogueIngredientDictionary,
  CatalogueMatchingIndex,
  CatalogueNormalizationMappings,
  CatalogueRecipeSummary,
  CatalogueSubstitutionEntry,
  FullCatalogueRecipe,
  MatchingRecipeIngredientRow,
} from '@/types/catalogue';
import type { SelectedIngredient } from './ingredientRecognizer';
import { classifyNonlinearIngredient } from './quantityScaler';
import {
  compareAvailableToRequirements,
  formatRecipeRequirementSummary,
  UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
  type QuantityComparisonOutcome,
} from './unitConverter';

export type MatchingMode = 'quick' | 'detailed';

/** Blueprint §5.3 & §6.1 approved ingredient states (zero invented states). */
export type MatchedIngredientState = 'available' | 'missing' | 'substituted' | 'partial';

export type MatchGroupKey = 'ready' | 'almost_ready' | 'explore_more';

export type MatchClassificationReason = 'all_verified' | 'missing_or_short' | 'quantity_unverified';

export interface MatchedIngredientDetail {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly role: 'essential' | 'optional';
  readonly state: MatchedIngredientState;
  /** Original source rows aggregated under this canonical ingredientId (preserves source units/quantities). */
  readonly requirementRows: readonly MatchingRecipeIngredientRow[];
  readonly requirementSummary: string;
  /** Detailed Mode quantity outcome (null in Quick Mode or when missing). */
  readonly quantityOutcome: QuantityComparisonOutcome | null;
  /** Exact Blueprint message when quantity cannot be reliably verified in Detailed Mode. */
  readonly quantityNotice: typeof UNABLE_TO_VERIFY_QUANTITY_MESSAGE | null;
  /** Present only when state === 'substituted' via an explicitly approved recipe-specific substitute. */
  readonly substitution: {
    readonly substitutionId: string;
    readonly substituteIngredientId: string;
    readonly substituteCanonicalName: string;
    readonly ratio: number;
    readonly notes: string;
  } | null;
}

export interface RecipeDislikeMatch {
  readonly displayName: string;
  readonly ingredientId: string | null;
}

export interface RecipeDislikeEvaluation {
  readonly hasDislikedIngredients: boolean;
  readonly matchedDislikes: readonly RecipeDislikeMatch[];
}

export interface RecipeMatchResult {
  readonly recipe: CatalogueRecipeSummary;
  readonly group: MatchGroupKey;
  readonly classificationReason: MatchClassificationReason;
  readonly essentialIngredients: readonly MatchedIngredientDetail[];
  readonly optionalIngredients: readonly MatchedIngredientDetail[];
  readonly totalEssentialCount: number;
  readonly availableEssentialCount: number;
  readonly substitutedEssentialCount: number;
  readonly partialEssentialCount: number;
  readonly missingEssentialCount: number;
  /** Essential ingredients present/substituted whose quantity could not be reliably verified in Detailed Mode. */
  readonly unverifiableEssentialCount: number;
  readonly hasQuantityUncertainty: boolean;
  /** Number of selected ingredients (essential or optional) matched by this recipe. */
  readonly matchedSelectedCount: number;
  readonly dislikes: RecipeDislikeEvaluation;
}

export interface IngredientMatchOutput {
  readonly mode: MatchingMode;
  readonly selectedCount: number;
  readonly canonicalSelectedCount: number;
  readonly manualSelectedCount: number;
  readonly totalMatched: number;
  readonly ready: readonly RecipeMatchResult[];
  readonly almostReady: readonly RecipeMatchResult[];
  readonly exploreMore: readonly RecipeMatchResult[];
}

export interface MatchRecipesOptions {
  readonly mode: MatchingMode;
  readonly selectedIngredients: readonly SelectedIngredient[];
  readonly recipes: readonly CatalogueRecipeSummary[];
  readonly matchingIndex: CatalogueMatchingIndex;
  readonly dictionary: CatalogueIngredientDictionary;
  readonly normalization: CatalogueNormalizationMappings;
  readonly substitutions?: readonly CatalogueSubstitutionEntry[];
  readonly dislikedIngredients?: readonly DislikedIngredientEntry[];
}

interface AggregatedIngredientRequirement {
  readonly ingredientId: string;
  readonly essentialRows: MatchingRecipeIngredientRow[];
  readonly optionalRows: MatchingRecipeIngredientRow[];
}

/**
 * Evaluates D02 disliked ingredients against a recipe's canonical ingredients (S5-D4).
 * Strictly separate from allergy evaluation. Never merges ambiguous or distinctFrom identities.
 */
export function evaluateRecipeDislikes(
  recipeIngredientIds: ReadonlySet<string>,
  dislikedIngredients: readonly DislikedIngredientEntry[],
  aliasToIngredientId: ReadonlyMap<string, string>,
  ambiguousNormTerms: ReadonlySet<string>,
  canonicalNormNameById: ReadonlyMap<string, string>,
): RecipeDislikeEvaluation {
  if (dislikedIngredients.length === 0 || recipeIngredientIds.size === 0) {
    return { hasDislikedIngredients: false, matchedDislikes: [] };
  }

  const matched: RecipeDislikeMatch[] = [];
  const seenKey = new Set<string>();

  for (const dislike of dislikedIngredients) {
    if (dislike.kind === 'canonical' && dislike.ingredientId !== null) {
      if (recipeIngredientIds.has(dislike.ingredientId) && !seenKey.has(dislike.ingredientId)) {
        seenKey.add(dislike.ingredientId);
        matched.push({
          displayName: dislike.displayName,
          ingredientId: dislike.ingredientId,
        });
      }
      continue;
    }

    // Manual disliked entry: safe exact normalized matching only; never guess ambiguous terms
    const normKey = normalizeSearchText(dislike.normalizedKey || dislike.displayName);
    if (!normKey || ambiguousNormTerms.has(normKey)) {
      continue;
    }

    const mappedId = aliasToIngredientId.get(normKey);
    if (mappedId && recipeIngredientIds.has(mappedId)) {
      if (!seenKey.has(mappedId)) {
        seenKey.add(mappedId);
        matched.push({
          displayName: dislike.displayName,
          ingredientId: mappedId,
        });
      }
      continue;
    }

    for (const ingId of recipeIngredientIds) {
      const canonicalNorm = canonicalNormNameById.get(ingId);
      if (canonicalNorm && canonicalNorm === normKey && !seenKey.has(ingId)) {
        seenKey.add(ingId);
        matched.push({
          displayName: dislike.displayName,
          ingredientId: ingId,
        });
      }
    }
  }

  return {
    hasDislikedIngredients: matched.length > 0,
    matchedDislikes: matched,
  };
}

function compareMatchResults(a: RecipeMatchResult, b: RecipeMatchResult): number {
  const aDeficit = a.missingEssentialCount + a.partialEssentialCount;
  const bDeficit = b.missingEssentialCount + b.partialEssentialCount;
  if (aDeficit !== bDeficit) {
    return aDeficit - bDeficit;
  }

  const aCoverage =
    a.totalEssentialCount > 0
      ? (a.availableEssentialCount + a.substitutedEssentialCount) / a.totalEssentialCount
      : 0;
  const bCoverage =
    b.totalEssentialCount > 0
      ? (b.availableEssentialCount + b.substitutedEssentialCount) / b.totalEssentialCount
      : 0;
  if (Math.abs(bCoverage - aCoverage) > 1e-9) {
    return bCoverage - aCoverage;
  }

  if (a.unverifiableEssentialCount !== b.unverifiableEssentialCount) {
    return a.unverifiableEssentialCount - b.unverifiableEssentialCount;
  }

  if (a.recipe.totalTimeMins !== b.recipe.totalTimeMins) {
    return a.recipe.totalTimeMins - b.recipe.totalTimeMins;
  }

  return (
    a.recipe.name.localeCompare(b.recipe.name) || a.recipe.recipeId.localeCompare(b.recipe.recipeId)
  );
}

interface EvaluateGroupRowsContext {
  readonly recipeId: string;
  readonly mode: MatchingMode;
  readonly selectedCanonicalMap: ReadonlyMap<string, SelectedIngredient>;
  readonly canonicalNameById: ReadonlyMap<string, string>;
  readonly approvedSubsByKey: ReadonlyMap<string, readonly CatalogueSubstitutionEntry[]>;
  readonly scaleRatio: number;
  readonly forceUnverifiableQuantity?: boolean;
}

function evaluateIngredientGroupRows(
  ingId: string,
  role: 'essential' | 'optional',
  rows: readonly MatchingRecipeIngredientRow[],
  ctx: EvaluateGroupRowsContext,
): MatchedIngredientDetail {
  const canonicalName = ctx.canonicalNameById.get(ingId) ?? ingId;
  const requirementSummary = formatRecipeRequirementSummary(rows);
  const directSelection = ctx.selectedCanonicalMap.get(ingId);

  const buildUnverifiableOutcome = (): QuantityComparisonOutcome => ({
    status: 'unverifiable',
    message: UNABLE_TO_VERIFY_QUANTITY_MESSAGE,
    hasAdditionalUncertainty: false,
    availableInBase: null,
    requiredMinInBase: null,
    shortageInBase: null,
    baseUnit: null,
  });

  // 1. Direct canonical match
  if (directSelection) {
    if (ctx.mode === 'quick') {
      return {
        ingredientId: ingId,
        canonicalName,
        role,
        state: 'available',
        requirementRows: rows,
        requirementSummary,
        quantityOutcome: null,
        quantityNotice: null,
        substitution: null,
      };
    }

    const outcome = ctx.forceUnverifiableQuantity
      ? buildUnverifiableOutcome()
      : compareAvailableToRequirements(
          directSelection.quantity,
          directSelection.unit,
          rows,
          ctx.scaleRatio,
        );
    const state: MatchedIngredientState = outcome.status === 'partial' ? 'partial' : 'available';
    return {
      ingredientId: ingId,
      canonicalName,
      role,
      state,
      requirementRows: rows,
      requirementSummary,
      quantityOutcome: outcome,
      quantityNotice: outcome.status === 'unverifiable' ? UNABLE_TO_VERIFY_QUANTITY_MESSAGE : null,
      substitution: null,
    };
  }

  // 2. Approved recipe-specific substitution check (S5-D6)
  const candidates = ctx.approvedSubsByKey.get(`${ctx.recipeId}::${ingId}`);
  if (candidates) {
    let bestDetail: MatchedIngredientDetail | null = null;
    let bestRank = -1;

    for (const sub of candidates) {
      const subSelection = ctx.selectedCanonicalMap.get(sub.substituteIngredientId);
      if (!subSelection) {
        continue;
      }

      const subMeta = {
        substitutionId: sub.substitutionId,
        substituteIngredientId: sub.substituteIngredientId,
        substituteCanonicalName:
          ctx.canonicalNameById.get(sub.substituteIngredientId) ?? sub.substituteIngredientId,
        ratio: sub.ratio,
        notes: sub.notes,
      };

      if (ctx.mode === 'quick') {
        bestDetail = {
          ingredientId: ingId,
          canonicalName,
          role,
          state: 'substituted',
          requirementRows: rows,
          requirementSummary,
          quantityOutcome: null,
          quantityNotice: null,
          substitution: subMeta,
        };
        break;
      }

      const outcome = ctx.forceUnverifiableQuantity
        ? buildUnverifiableOutcome()
        : compareAvailableToRequirements(
            subSelection.quantity,
            subSelection.unit,
            rows,
            sub.ratio * ctx.scaleRatio,
          );
      const rank =
        outcome.status === 'sufficient' || outcome.status === 'presence_only'
          ? 3
          : outcome.status === 'unverifiable'
            ? 2
            : 1;

      if (rank > bestRank) {
        bestRank = rank;
        bestDetail = {
          ingredientId: ingId,
          canonicalName,
          role,
          state: outcome.status === 'partial' ? 'partial' : 'substituted',
          requirementRows: rows,
          requirementSummary,
          quantityOutcome: outcome,
          quantityNotice:
            outcome.status === 'unverifiable' ? UNABLE_TO_VERIFY_QUANTITY_MESSAGE : null,
          substitution: subMeta,
        };
      }
    }

    if (bestDetail) {
      return bestDetail;
    }
  }

  // 3. Not covered -> Missing
  return {
    ingredientId: ingId,
    canonicalName,
    role,
    state: 'missing',
    requirementRows: rows,
    requirementSummary,
    quantityOutcome: null,
    quantityNotice: null,
    substitution: null,
  };
}

/**
 * Pure, deterministic Ingredient Intelligence matching engine
 * (Blueprint §5.3, §7.2, §7.3; Decisions S5-D2, S5-D3, S5-D4, S5-D6).
 *
 * - Never assumes staples (salt, oil, spices, water) are available unless explicitly selected.
 * - Aggregates duplicate canonical ingredient rows within each recipe so an ingredient is never double-counted.
 * - Excludes optional/garnish ingredients from Ready/Almost Ready/Explore More classification.
 * - Counts ONLY explicitly approved recipe-specific substitutions.
 * - Separates presence verification from quantity verification in Detailed Mode.
 * - Never classifies a recipe with unproven quantity sufficiency as Ready to Cook,
 *   and never fabricates a missing/shortage count for uncertain quantities.
 */
export function matchRecipesByIngredients(options: MatchRecipesOptions): IngredientMatchOutput {
  const {
    mode,
    selectedIngredients,
    recipes,
    matchingIndex,
    dictionary,
    normalization,
    substitutions = [],
    dislikedIngredients = [],
  } = options;

  const selectedCanonicalMap = new Map<string, SelectedIngredient>();
  let manualSelectedCount = 0;

  for (const item of selectedIngredients) {
    if (item.kind === 'canonical' && item.ingredientId !== null) {
      // Preserve first entry if duplicates somehow passed directly to engine
      if (!selectedCanonicalMap.has(item.ingredientId)) {
        selectedCanonicalMap.set(item.ingredientId, item);
      }
    } else if (item.kind === 'manual') {
      manualSelectedCount += 1;
    }
  }

  if (selectedIngredients.length === 0 || selectedCanonicalMap.size === 0) {
    return {
      mode,
      selectedCount: selectedIngredients.length,
      canonicalSelectedCount: selectedCanonicalMap.size,
      manualSelectedCount,
      totalMatched: 0,
      ready: [],
      almostReady: [],
      exploreMore: [],
    };
  }

  // Lookups built once per matching run
  const canonicalNameById = new Map<string, string>();
  const canonicalNormNameById = new Map<string, string>();
  for (const ing of dictionary.ingredients) {
    canonicalNameById.set(ing.ingredientId, ing.canonicalName);
    canonicalNormNameById.set(ing.ingredientId, normalizeSearchText(ing.canonicalName));
  }

  const aliasToIngredientId = new Map<string, string>();
  for (const entry of normalization.aliasToIngredient) {
    const norm = normalizeSearchText(entry.normalizedAlias);
    if (norm && !aliasToIngredientId.has(norm)) {
      aliasToIngredientId.set(norm, entry.ingredientId);
    }
  }
  const ambiguousNormTerms = new Set<string>(
    normalization.ambiguousOrCompoundTerms.map((t) => normalizeSearchText(t.normalizedTerm)),
  );

  // Index strictly APPROVED recipe-specific substitutions by `${recipeId}::${originalIngredientId}`
  const approvedSubsByKey = new Map<string, CatalogueSubstitutionEntry[]>();
  for (const sub of substitutions) {
    if (sub.approvalStatus !== 'approved') {
      continue;
    }
    const key = `${sub.recipeId}::${sub.originalIngredientId}`;
    const list = approvedSubsByKey.get(key) ?? [];
    list.push(sub);
    approvedSubsByKey.set(key, list);
  }

  const matchingRowsByRecipeId = new Map<string, readonly MatchingRecipeIngredientRow[]>();
  for (const entry of matchingIndex.recipes) {
    matchingRowsByRecipeId.set(entry.recipeId, entry.ingredients);
  }

  const ready: RecipeMatchResult[] = [];
  const almostReady: RecipeMatchResult[] = [];
  const exploreMore: RecipeMatchResult[] = [];

  for (const recipe of recipes) {
    const rawRows = matchingRowsByRecipeId.get(recipe.recipeId);
    if (!rawRows || rawRows.length === 0) {
      continue;
    }

    // Group rows by canonical ingredientId in recipe order (prevents duplicate-row double counting)
    const grouped = new Map<string, AggregatedIngredientRequirement>();
    const allRecipeIngredientIds = new Set<string>();

    for (const row of rawRows) {
      allRecipeIngredientIds.add(row.ingredientId);
      let agg = grouped.get(row.ingredientId);
      if (!agg) {
        agg = {
          ingredientId: row.ingredientId,
          essentialRows: [],
          optionalRows: [],
        };
        grouped.set(row.ingredientId, agg);
      }
      if (row.role === 'optional') {
        agg.optionalRows.push(row);
      } else {
        agg.essentialRows.push(row);
      }
    }

    // Quick pre-check: does this recipe touch at least 1 selected canonical ingredient
    // (directly or via an explicitly approved recipe-specific substitute)?
    let matchedSelectedCount = 0;
    for (const ingId of allRecipeIngredientIds) {
      if (selectedCanonicalMap.has(ingId)) {
        matchedSelectedCount += 1;
        continue;
      }
      const subs = approvedSubsByKey.get(`${recipe.recipeId}::${ingId}`);
      if (subs && subs.some((s) => selectedCanonicalMap.has(s.substituteIngredientId))) {
        matchedSelectedCount += 1;
      }
    }

    if (matchedSelectedCount === 0) {
      continue;
    }

    const essentialIngredients: MatchedIngredientDetail[] = [];
    const optionalIngredients: MatchedIngredientDetail[] = [];

    let availableEssentialCount = 0;
    let substitutedEssentialCount = 0;
    let partialEssentialCount = 0;
    let missingEssentialCount = 0;
    let unverifiableEssentialCount = 0;

    const evaluateGroupRows = (
      ingId: string,
      role: 'essential' | 'optional',
      rows: readonly MatchingRecipeIngredientRow[],
    ): MatchedIngredientDetail =>
      evaluateIngredientGroupRows(ingId, role, rows, {
        recipeId: recipe.recipeId,
        mode,
        selectedCanonicalMap,
        canonicalNameById,
        approvedSubsByKey,
        scaleRatio: 1,
      });

    for (const agg of grouped.values()) {
      // If an ingredient has ANY essential row in the recipe, its essential requirement is evaluated
      // as ONE canonical essential ingredient (duplicate rows aggregated, never double-counted).
      if (agg.essentialRows.length > 0) {
        const detail = evaluateGroupRows(agg.ingredientId, 'essential', agg.essentialRows);
        essentialIngredients.push(detail);

        if (detail.state === 'missing') {
          missingEssentialCount += 1;
        } else if (detail.state === 'partial') {
          partialEssentialCount += 1;
        } else if (detail.state === 'substituted') {
          substitutedEssentialCount += 1;
          if (detail.quantityOutcome?.status === 'unverifiable') {
            unverifiableEssentialCount += 1;
          }
        } else {
          availableEssentialCount += 1;
          if (detail.quantityOutcome?.status === 'unverifiable') {
            unverifiableEssentialCount += 1;
          }
        }
      }

      // Preserve optional/garnish rows independently (even when the same canonical ingredient
      // also appears as an essential row); optional rows NEVER affect classification counts.
      if (agg.optionalRows.length > 0) {
        optionalIngredients.push(evaluateGroupRows(agg.ingredientId, 'optional', agg.optionalRows));
      }
    }

    const confirmedDeficit = missingEssentialCount + partialEssentialCount;
    let group: MatchGroupKey;
    let classificationReason: MatchClassificationReason;

    if (confirmedDeficit === 0 && unverifiableEssentialCount === 0) {
      group = 'ready';
      classificationReason = 'all_verified';
    } else if (confirmedDeficit === 0 && unverifiableEssentialCount > 0) {
      // S5-D3 & Section 6.4: Quantity uncertainty prevents proving Ready to Cook,
      // yet NEVER manufactures a missing/shortage count or pushes into Explore More.
      group = 'almost_ready';
      classificationReason = 'quantity_unverified';
    } else if (confirmedDeficit <= 3) {
      group = 'almost_ready';
      classificationReason = 'missing_or_short';
    } else {
      group = 'explore_more';
      classificationReason = 'missing_or_short';
    }

    const dislikes = evaluateRecipeDislikes(
      allRecipeIngredientIds,
      dislikedIngredients,
      aliasToIngredientId,
      ambiguousNormTerms,
      canonicalNormNameById,
    );

    const result: RecipeMatchResult = {
      recipe,
      group,
      classificationReason,
      essentialIngredients,
      optionalIngredients,
      totalEssentialCount: essentialIngredients.length,
      availableEssentialCount,
      substitutedEssentialCount,
      partialEssentialCount,
      missingEssentialCount,
      unverifiableEssentialCount,
      hasQuantityUncertainty: unverifiableEssentialCount > 0,
      matchedSelectedCount,
      dislikes,
    };

    if (group === 'ready') {
      ready.push(result);
    } else if (group === 'almost_ready') {
      almostReady.push(result);
    } else {
      exploreMore.push(result);
    }
  }

  ready.sort(compareMatchResults);
  almostReady.sort(compareMatchResults);
  exploreMore.sort(compareMatchResults);

  return {
    mode,
    selectedCount: selectedIngredients.length,
    canonicalSelectedCount: selectedCanonicalMap.size,
    manualSelectedCount,
    totalMatched: ready.length + almostReady.length + exploreMore.length,
    ready,
    almostReady,
    exploreMore,
  };
}

export interface AnalyzeRecipeIngredientsOptions {
  readonly recipe: Pick<FullCatalogueRecipe, 'recipeId' | 'servings' | 'ingredients'>;
  readonly mode: MatchingMode;
  readonly selectedIngredients: readonly SelectedIngredient[];
  readonly selectedServings: number;
  readonly dictionary: CatalogueIngredientDictionary;
  readonly normalization: CatalogueNormalizationMappings;
  readonly substitutions?: readonly CatalogueSubstitutionEntry[];
  readonly dislikedIngredients?: readonly DislikedIngredientEntry[];
}

export interface SingleRecipeIngredientAnalysis {
  readonly hasActiveSelection: boolean;
  readonly mode: MatchingMode;
  readonly selectedCount: number;
  readonly essentialIngredients: readonly MatchedIngredientDetail[];
  readonly optionalIngredients: readonly MatchedIngredientDetail[];
  readonly totalEssentialCount: number;
  readonly availableEssentialCount: number;
  readonly substitutedEssentialCount: number;
  readonly partialEssentialCount: number;
  readonly missingEssentialCount: number;
  readonly unverifiableEssentialCount: number;
  readonly hasQuantityUncertainty: boolean;
  /** Keyed by `${ingredientId}::${role}` for O(1) lookup per ingredient row on Recipe Details. */
  readonly detailByIngredientAndRole: ReadonlyMap<string, MatchedIngredientDetail>;
  /** Neutral D02 disliked-ingredient evaluation (strictly separate from allergies). */
  readonly dislikes: RecipeDislikeEvaluation;
}

/**
 * Pure single-recipe ingredient analyzer for Recipe Details (Blueprint §5.4, §7.2–§7.3; S6-D3, S6-D11).
 * Reuses the exact Stage 5 deduplication, substitution, unit-conversion, and D02 dislike engine.
 *
 * When servings are scaled in Detailed Mode, nonlinear ingredients (which retain their authored
 * quantity per S6-D3 for user-discretionary adjustment) report `Unable to verify quantity`
 * rather than falsely asserting an exact shortage or proven sufficiency.
 */
export function analyzeRecipeIngredients(
  options: AnalyzeRecipeIngredientsOptions,
): SingleRecipeIngredientAnalysis {
  const {
    recipe,
    mode,
    selectedIngredients,
    selectedServings,
    dictionary,
    normalization,
    substitutions = [],
    dislikedIngredients = [],
  } = options;

  const canonicalNameById = new Map<string, string>();
  const canonicalNormNameById = new Map<string, string>();
  for (const ing of dictionary.ingredients) {
    canonicalNameById.set(ing.ingredientId, ing.canonicalName);
    canonicalNormNameById.set(ing.ingredientId, normalizeSearchText(ing.canonicalName));
  }

  const aliasToIngredientId = new Map<string, string>();
  for (const entry of normalization.aliasToIngredient) {
    const norm = normalizeSearchText(entry.normalizedAlias);
    if (norm && !aliasToIngredientId.has(norm)) {
      aliasToIngredientId.set(norm, entry.ingredientId);
    }
  }
  const ambiguousNormTerms = new Set<string>(
    normalization.ambiguousOrCompoundTerms.map((t) => normalizeSearchText(t.normalizedTerm)),
  );

  const allRecipeIngredientIds = new Set<string>();
  for (const ing of recipe.ingredients) {
    if (ing.ingredientId) {
      allRecipeIngredientIds.add(ing.ingredientId);
    }
  }

  const dislikes = evaluateRecipeDislikes(
    allRecipeIngredientIds,
    dislikedIngredients,
    aliasToIngredientId,
    ambiguousNormTerms,
    canonicalNormNameById,
  );

  const selectedCanonicalMap = new Map<string, SelectedIngredient>();
  for (const item of selectedIngredients) {
    if (item.kind === 'canonical' && item.ingredientId !== null) {
      if (!selectedCanonicalMap.has(item.ingredientId)) {
        selectedCanonicalMap.set(item.ingredientId, item);
      }
    }
  }

  const detailByIngredientAndRole = new Map<string, MatchedIngredientDetail>();

  if (selectedIngredients.length === 0) {
    return {
      hasActiveSelection: false,
      mode,
      selectedCount: 0,
      essentialIngredients: [],
      optionalIngredients: [],
      totalEssentialCount: 0,
      availableEssentialCount: 0,
      substitutedEssentialCount: 0,
      partialEssentialCount: 0,
      missingEssentialCount: 0,
      unverifiableEssentialCount: 0,
      hasQuantityUncertainty: false,
      detailByIngredientAndRole,
      dislikes,
    };
  }

  const approvedSubsByKey = new Map<string, CatalogueSubstitutionEntry[]>();
  for (const sub of substitutions) {
    if (sub.approvalStatus !== 'approved' || sub.recipeId !== recipe.recipeId) {
      continue;
    }
    const key = `${sub.recipeId}::${sub.originalIngredientId}`;
    const list = approvedSubsByKey.get(key) ?? [];
    list.push(sub);
    approvedSubsByKey.set(key, list);
  }

  const grouped = new Map<
    string,
    {
      ingredientId: string;
      essentialRows: MatchingRecipeIngredientRow[];
      optionalRows: MatchingRecipeIngredientRow[];
      isNonlinear: boolean;
    }
  >();

  for (const ing of recipe.ingredients) {
    if (!ing.ingredientId) {
      continue;
    }
    let agg = grouped.get(ing.ingredientId);
    if (!agg) {
      agg = {
        ingredientId: ing.ingredientId,
        essentialRows: [],
        optionalRows: [],
        isNonlinear: classifyNonlinearIngredient(ing).isNonlinear,
      };
      grouped.set(ing.ingredientId, agg);
    }
    const row: MatchingRecipeIngredientRow = {
      ingredientId: ing.ingredientId,
      role: ing.role,
      quantity: ing.quantity,
      quantityMax: ing.quantityMax,
      unit: ing.unit,
      unitNormalized: ing.unitNormalized,
      quantityType: ing.quantityType,
    };
    if (ing.role === 'optional') {
      agg.optionalRows.push(row);
    } else {
      agg.essentialRows.push(row);
    }
  }

  const baseServings = recipe.servings > 0 ? recipe.servings : 1;
  const isScaled = selectedServings !== baseServings;
  const scaleRatio = selectedServings > 0 ? selectedServings / baseServings : 1;

  const essentialIngredients: MatchedIngredientDetail[] = [];
  const optionalIngredients: MatchedIngredientDetail[] = [];

  let availableEssentialCount = 0;
  let substitutedEssentialCount = 0;
  let partialEssentialCount = 0;
  let missingEssentialCount = 0;
  let unverifiableEssentialCount = 0;

  for (const agg of grouped.values()) {
    const forceUnverifiableNonlinear = mode === 'detailed' && isScaled && agg.isNonlinear;

    if (agg.essentialRows.length > 0) {
      const hasNumericRows = agg.essentialRows.some(
        (r) => r.quantityType !== 'to_taste' && r.quantityType !== 'as_required',
      );
      const detail = evaluateIngredientGroupRows(agg.ingredientId, 'essential', agg.essentialRows, {
        recipeId: recipe.recipeId,
        mode,
        selectedCanonicalMap,
        canonicalNameById,
        approvedSubsByKey,
        scaleRatio: agg.isNonlinear ? 1 : scaleRatio,
        forceUnverifiableQuantity: forceUnverifiableNonlinear && hasNumericRows,
      });
      essentialIngredients.push(detail);
      detailByIngredientAndRole.set(`${agg.ingredientId}::essential`, detail);

      if (detail.state === 'missing') {
        missingEssentialCount += 1;
      } else if (detail.state === 'partial') {
        partialEssentialCount += 1;
      } else if (detail.state === 'substituted') {
        substitutedEssentialCount += 1;
        if (detail.quantityOutcome?.status === 'unverifiable') {
          unverifiableEssentialCount += 1;
        }
      } else {
        availableEssentialCount += 1;
        if (detail.quantityOutcome?.status === 'unverifiable') {
          unverifiableEssentialCount += 1;
        }
      }
    }

    if (agg.optionalRows.length > 0) {
      const hasNumericRows = agg.optionalRows.some(
        (r) => r.quantityType !== 'to_taste' && r.quantityType !== 'as_required',
      );
      const detail = evaluateIngredientGroupRows(agg.ingredientId, 'optional', agg.optionalRows, {
        recipeId: recipe.recipeId,
        mode,
        selectedCanonicalMap,
        canonicalNameById,
        approvedSubsByKey,
        scaleRatio: agg.isNonlinear ? 1 : scaleRatio,
        forceUnverifiableQuantity: forceUnverifiableNonlinear && hasNumericRows,
      });
      optionalIngredients.push(detail);
      detailByIngredientAndRole.set(`${agg.ingredientId}::optional`, detail);
    }
  }

  return {
    hasActiveSelection: true,
    mode,
    selectedCount: selectedIngredients.length,
    essentialIngredients,
    optionalIngredients,
    totalEssentialCount: essentialIngredients.length,
    availableEssentialCount,
    substitutedEssentialCount,
    partialEssentialCount,
    missingEssentialCount,
    unverifiableEssentialCount,
    hasQuantityUncertainty: unverifiableEssentialCount > 0,
    detailByIngredientAndRole,
    dislikes,
  };
}
