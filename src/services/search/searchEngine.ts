import type {
  CatalogueDiscoveryBundle,
  CatalogueRecipeSummary,
  CuisineGroup,
} from '@/types/catalogue';
import {
  extractFilterFacets,
  hasActiveFilters,
  matchesDiscoveryFilters,
  sortScoredRecipes,
  type DiscoveryFilterFacets,
  type DiscoveryFilterState,
  type ScoredRecipe,
} from './filters';
import { matchToken, normalizeSearchText, tokenizeQuery } from './normalizeQuery';

export interface RecipeSuggestion {
  readonly recipeId: string;
  readonly name: string;
  readonly cuisineDisplay: string;
  readonly totalTimeMins: number;
}

export interface IngredientSuggestion {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly matchedAlias: string | null;
  readonly recipeCount: number;
}

export interface CuisineSuggestion {
  readonly cuisineDisplay: string;
  readonly cuisineGroup: CuisineGroup;
  readonly recipeCount: number;
}

/** Blueprint §5.2 + Stage 4 Plan Unit 2: capped live grouped suggestions (5 / 4 / 3). */
export interface GroupedSearchSuggestions {
  readonly recipes: readonly RecipeSuggestion[];
  readonly ingredients: readonly IngredientSuggestion[];
  readonly cuisines: readonly CuisineSuggestion[];
}

export interface NoResultsRecoverySuggestion {
  readonly id: string;
  readonly label: string;
  readonly resultCount: number;
  readonly nextFilters: DiscoveryFilterState;
}

export interface DiscoverySearchResult {
  readonly recipes: readonly CatalogueRecipeSummary[];
  readonly totalCount: number;
  readonly recoverySuggestions: readonly NoResultsRecoverySuggestion[];
}

interface IndexedRecipe {
  readonly recipe: CatalogueRecipeSummary;
  readonly normName: string;
  readonly nameTokens: readonly string[];
  readonly normCuisineDisplay: string;
  readonly cuisineTokens: readonly string[];
  readonly normCuisineGroup: string;
  readonly ingredientIdSet: ReadonlySet<string>;
}

interface IndexedIngredient {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly normCanonical: string;
  readonly canonicalTokens: readonly string[];
  readonly aliases: readonly {
    readonly display: string;
    readonly normalized: string;
    readonly tokens: readonly string[];
  }[];
  readonly distinctFrom: ReadonlySet<string>;
  readonly recipeCount: number;
}

interface IndexedCuisine {
  readonly cuisineDisplay: string;
  readonly cuisineGroup: CuisineGroup;
  readonly normDisplay: string;
  readonly tokens: readonly string[];
  readonly recipeCount: number;
}

export interface DiscoverySearchEngine {
  readonly facets: DiscoveryFilterFacets;
  readonly recipes: readonly CatalogueRecipeSummary[];
  search(filters: DiscoveryFilterState): DiscoverySearchResult;
  getSuggestions(query: string): GroupedSearchSuggestions;
}

const MAX_RECIPE_SUGGESTIONS = 5;
const MAX_INGREDIENT_SUGGESTIONS = 4;
const MAX_CUISINE_SUGGESTIONS = 3;

/**
 * Zero-dependency deterministic search engine (S4-D2).
 * Supports recipe names, canonical/aliased ingredients (English/Hindi/regional),
 * cuisines, bounded fuzzy spelling, and strict distinct-ingredient preservation.
 */
export function createDiscoverySearchEngine(
  bundle: CatalogueDiscoveryBundle,
): DiscoverySearchEngine {
  const recipes = bundle.searchIndex.recipes;
  const facets = extractFilterFacets(recipes);

  // Count how many curated recipes contain each canonical ingredient and cuisine
  const ingredientRecipeCounts = new Map<string, number>();
  const cuisineRecipeCounts = new Map<string, { group: CuisineGroup; count: number }>();

  const indexedRecipes: IndexedRecipe[] = recipes.map((recipe) => {
    const ingSet = new Set<string>(recipe.ingredientIds);
    for (const ingId of ingSet) {
      ingredientRecipeCounts.set(ingId, (ingredientRecipeCounts.get(ingId) ?? 0) + 1);
    }

    const existingCuisine = cuisineRecipeCounts.get(recipe.cuisineDisplay);
    if (existingCuisine) {
      existingCuisine.count += 1;
    } else {
      cuisineRecipeCounts.set(recipe.cuisineDisplay, {
        group: recipe.cuisineGroup,
        count: 1,
      });
    }

    return {
      recipe,
      normName: normalizeSearchText(recipe.name),
      nameTokens: tokenizeQuery(recipe.name),
      normCuisineDisplay: normalizeSearchText(recipe.cuisineDisplay),
      cuisineTokens: tokenizeQuery(recipe.cuisineDisplay),
      normCuisineGroup: normalizeSearchText(recipe.cuisineGroup),
      ingredientIdSet: ingSet,
    };
  });

  // Build exact alias lookup map (normalizedAlias -> ingredientId) from Stage 2 normalization mappings
  const exactAliasToIngredientId = new Map<
    string,
    { ingredientId: string; displayAlias: string }
  >();
  const aliasesByIngredientId = new Map<
    string,
    Array<{ display: string; normalized: string; tokens: readonly string[] }>
  >();

  for (const entry of bundle.normalization.aliasToIngredient) {
    const norm = normalizeSearchText(entry.normalizedAlias);
    if (!norm) continue;
    if (!exactAliasToIngredientId.has(norm)) {
      exactAliasToIngredientId.set(norm, {
        ingredientId: entry.ingredientId,
        displayAlias: entry.displayAlias,
      });
    }
    const list = aliasesByIngredientId.get(entry.ingredientId) ?? [];
    list.push({
      display: entry.displayAlias,
      normalized: norm,
      tokens: tokenizeQuery(norm),
    });
    aliasesByIngredientId.set(entry.ingredientId, list);
  }

  const indexedIngredients: IndexedIngredient[] = bundle.dictionary.ingredients.map((ing) => {
    const normCanonical = normalizeSearchText(ing.canonicalName);
    if (!exactAliasToIngredientId.has(normCanonical)) {
      exactAliasToIngredientId.set(normCanonical, {
        ingredientId: ing.ingredientId,
        displayAlias: ing.canonicalName,
      });
    }
    return {
      ingredientId: ing.ingredientId,
      canonicalName: ing.canonicalName,
      normCanonical,
      canonicalTokens: tokenizeQuery(ing.canonicalName),
      aliases: aliasesByIngredientId.get(ing.ingredientId) ?? [],
      distinctFrom: new Set(ing.distinctFrom),
      recipeCount: ingredientRecipeCounts.get(ing.ingredientId) ?? 0,
    };
  });

  const indexedCuisines: IndexedCuisine[] = Array.from(cuisineRecipeCounts.entries())
    .map(([cuisineDisplay, info]) => ({
      cuisineDisplay,
      cuisineGroup: info.group,
      normDisplay: normalizeSearchText(cuisineDisplay),
      tokens: tokenizeQuery(cuisineDisplay),
      recipeCount: info.count,
    }))
    .sort(
      (a, b) => b.recipeCount - a.recipeCount || a.cuisineDisplay.localeCompare(b.cuisineDisplay),
    );

  /**
   * Resolves a normalized query and its tokens into matching canonical ingredient IDs
   * while strictly preserving distinct ingredient identities (never merging distinctFrom pairs).
   */
  function resolveQueryIngredients(
    normQuery: string,
    queryTokens: readonly string[],
  ): Map<string, { score: number; matchedAlias: string | null }> {
    const matches = new Map<string, { score: number; matchedAlias: string | null }>();
    const exactFullHit = exactAliasToIngredientId.get(normQuery);

    if (exactFullHit) {
      const target = indexedIngredients.find((i) => i.ingredientId === exactFullHit.ingredientId);
      const aliasLabel =
        target && normalizeSearchText(target.canonicalName) !== normQuery
          ? exactFullHit.displayAlias
          : null;
      matches.set(exactFullHit.ingredientId, { score: 120, matchedAlias: aliasLabel });
      // Exact full-phrase ingredient match: strictly do not expand into distinctFrom counterparts
      return matches;
    }

    // Check individual tokens for exact alias matches (e.g. "aloo paratha" -> token "aloo" -> Potato)
    const excludedDistinctIds = new Set<string>();
    for (const token of queryTokens) {
      const tokenHit = exactAliasToIngredientId.get(token);
      if (tokenHit) {
        const ing = indexedIngredients.find((i) => i.ingredientId === tokenHit.ingredientId);
        if (ing) {
          for (const d of ing.distinctFrom) {
            excludedDistinctIds.add(d);
          }
          const aliasLabel =
            normalizeSearchText(ing.canonicalName) !== token ? tokenHit.displayAlias : null;
          const prev = matches.get(ing.ingredientId);
          if (!prev || 85 > prev.score) {
            matches.set(ing.ingredientId, { score: 85, matchedAlias: aliasLabel });
          }
        }
      }
    }

    // Prefix / multi-token / bounded-fuzzy matching across canonical names & aliases
    for (const ing of indexedIngredients) {
      if (ing.recipeCount === 0) continue;
      if (excludedDistinctIds.has(ing.ingredientId) && !matches.has(ing.ingredientId)) {
        continue;
      }

      // Check full phrase prefix on canonical name or any alias
      if (normQuery.length >= 2 && ing.normCanonical.startsWith(normQuery)) {
        const prev = matches.get(ing.ingredientId);
        if (!prev || 95 > prev.score) {
          matches.set(ing.ingredientId, { score: 95, matchedAlias: null });
        }
        continue;
      }

      let bestAliasScore = 0;
      let bestAliasDisplay: string | null = null;

      for (const al of ing.aliases) {
        if (normQuery.length >= 2 && al.normalized.startsWith(normQuery)) {
          const score = 90;
          if (score > bestAliasScore) {
            bestAliasScore = score;
            bestAliasDisplay = al.normalized !== ing.normCanonical ? al.display : null;
          }
          break;
        }
      }

      if (bestAliasScore > 0) {
        const prev = matches.get(ing.ingredientId);
        if (!prev || bestAliasScore > prev.score) {
          matches.set(ing.ingredientId, { score: bestAliasScore, matchedAlias: bestAliasDisplay });
        }
        continue;
      }

      // Multi-token check: require EVERY query token to match either canonical or alias tokens
      // (prevents "coriander leaves" from matching "coriander seeds")
      const candidatePools: Array<{ tokens: readonly string[]; display: string | null }> = [
        { tokens: ing.canonicalTokens, display: null },
        ...ing.aliases.map((a) => ({
          tokens: a.tokens,
          display: a.normalized !== ing.normCanonical ? a.display : null,
        })),
      ];

      let bestPoolScore = 0;
      let bestPoolAlias: string | null = null;

      for (const pool of candidatePools) {
        let allMatched = true;
        let poolScore = 0;
        let exactCount = 0;
        for (const qt of queryTokens) {
          let tokenBest = 0;
          for (const ct of pool.tokens) {
            const res = matchToken(qt, ct);
            if (res.kind === 'exact') {
              tokenBest = Math.max(tokenBest, 35);
            } else if (res.kind === 'prefix') {
              tokenBest = Math.max(tokenBest, 26);
            } else if (res.kind === 'fuzzy') {
              tokenBest = Math.max(tokenBest, res.distance === 1 ? 18 : 12);
            }
          }
          if (tokenBest === 0) {
            allMatched = false;
            break;
          }
          if (tokenBest >= 35) exactCount += 1;
          poolScore += tokenBest;
        }

        if (allMatched && poolScore > bestPoolScore) {
          // Bonus when every token matched cleanly
          bestPoolScore = poolScore + (exactCount === queryTokens.length ? 15 : 0);
          bestPoolAlias = pool.display;
        }
      }

      if (bestPoolScore > 0) {
        const prev = matches.get(ing.ingredientId);
        if (!prev || bestPoolScore > prev.score) {
          matches.set(ing.ingredientId, { score: bestPoolScore, matchedAlias: bestPoolAlias });
        }
      }
    }

    return matches;
  }

  function scoreRecipeForQuery(
    entry: IndexedRecipe,
    normQuery: string,
    queryTokens: readonly string[],
    matchedIngredients: ReadonlyMap<string, { score: number; matchedAlias: string | null }>,
  ): number {
    let totalScore = 0;

    // 1. Whole-phrase recipe name match
    if (entry.normName === normQuery) {
      totalScore += 300;
    } else if (entry.normName.startsWith(normQuery)) {
      totalScore += 210;
    } else if (normQuery.length >= 3 && entry.normName.includes(normQuery)) {
      totalScore += 155;
    }

    // 2. Whole-phrase cuisine match
    if (entry.normCuisineDisplay === normQuery || entry.normCuisineGroup === normQuery) {
      totalScore += 130;
    } else if (
      normQuery.length >= 3 &&
      (entry.normCuisineDisplay.startsWith(normQuery) ||
        entry.normCuisineGroup.startsWith(normQuery))
    ) {
      totalScore += 95;
    }

    // 3. Resolved ingredient ID match (including Hindi/English/regional aliases)
    let matchedIngCount = 0;
    let bestIngScore = 0;
    for (const [ingId, meta] of matchedIngredients) {
      if (entry.ingredientIdSet.has(ingId)) {
        matchedIngCount += 1;
        if (meta.score > bestIngScore) {
          bestIngScore = meta.score;
        }
      }
    }
    if (matchedIngCount > 0) {
      totalScore += bestIngScore + Math.min(30, (matchedIngCount - 1) * 10);
    }

    // 4. Token-level scoring across name + cuisine + ingredient alias hits
    let tokensCovered = 0;
    let tokenScoreSum = 0;
    for (const qt of queryTokens) {
      let bestForToken = 0;

      for (const nt of entry.nameTokens) {
        const res = matchToken(qt, nt);
        if (res.kind === 'exact') bestForToken = Math.max(bestForToken, 60);
        else if (res.kind === 'prefix') bestForToken = Math.max(bestForToken, 44);
        else if (res.kind === 'fuzzy') {
          bestForToken = Math.max(bestForToken, res.distance === 1 ? 28 : 18);
        }
      }

      for (const ct of entry.cuisineTokens) {
        const res = matchToken(qt, ct);
        if (res.kind === 'exact') bestForToken = Math.max(bestForToken, 40);
        else if (res.kind === 'prefix') bestForToken = Math.max(bestForToken, 28);
        else if (res.kind === 'fuzzy') {
          bestForToken = Math.max(bestForToken, res.distance === 1 ? 18 : 10);
        }
      }

      if (bestForToken === 0) {
        const exactTokenIng = exactAliasToIngredientId.get(qt);
        if (exactTokenIng && entry.ingredientIdSet.has(exactTokenIng.ingredientId)) {
          bestForToken = 48;
        }
      }

      if (bestForToken > 0) {
        tokensCovered += 1;
        tokenScoreSum += bestForToken;
      }
    }

    // Require multi-token queries to cover all tokens via name/cuisine/resolved-ingredients,
    // OR match via a full resolved ingredient/phrase hit.
    if (queryTokens.length > 1) {
      if (tokensCovered === queryTokens.length) {
        totalScore += tokenScoreSum + 40;
      } else if (totalScore === 0) {
        // Only allow partial coverage if >= 50% of tokens matched strongly via exact/prefix
        return 0;
      }
    } else if (tokensCovered === 1) {
      totalScore += tokenScoreSum;
    }

    return totalScore;
  }

  function runScoredFilter(filters: DiscoveryFilterState): ScoredRecipe[] {
    const normQuery = normalizeSearchText(filters.query);
    const queryTokens = tokenizeQuery(filters.query);

    if (queryTokens.length === 0) {
      const matched: ScoredRecipe[] = [];
      for (const entry of indexedRecipes) {
        if (matchesDiscoveryFilters(entry.recipe, filters)) {
          matched.push({ recipe: entry.recipe, score: 1 });
        }
      }
      return matched;
    }

    const matchedIngredients = resolveQueryIngredients(normQuery, queryTokens);
    const scored: ScoredRecipe[] = [];

    for (const entry of indexedRecipes) {
      if (!matchesDiscoveryFilters(entry.recipe, filters)) {
        continue;
      }
      const score = scoreRecipeForQuery(entry, normQuery, queryTokens, matchedIngredients);
      if (score > 0) {
        scored.push({ recipe: entry.recipe, score });
      }
    }

    return scored;
  }

  function buildRecoverySuggestions(filters: DiscoveryFilterState): NoResultsRecoverySuggestion[] {
    const suggestions: NoResultsRecoverySuggestion[] = [];
    const addIfMatches = (id: string, label: string, nextFilters: DiscoveryFilterState) => {
      const count = runScoredFilter(nextFilters).length;
      if (count > 0) {
        suggestions.push({ id, label, resultCount: count, nextFilters });
      }
    };

    // 1. If filters are active alongside query, try relaxing individual filter dimensions
    if (filters.collectionId !== null) {
      addIfMatches('relax-collection', 'Search outside this collection', {
        ...filters,
        collectionId: null,
      });
    }
    if (filters.courses.length > 0) {
      addIfMatches('relax-course', 'Remove course filter', { ...filters, courses: [] });
    }
    if (filters.timeBuckets.length > 0) {
      addIfMatches('relax-time', 'Remove cooking time filter', { ...filters, timeBuckets: [] });
    }
    if (filters.difficulties.length > 0) {
      addIfMatches('relax-difficulty', 'Remove difficulty filter', {
        ...filters,
        difficulties: [],
      });
    }
    if (filters.cuisines.length > 0 || filters.cuisineGroups.length > 0) {
      addIfMatches('relax-cuisine', 'Browse all cuisines', {
        ...filters,
        cuisineGroups: [],
        cuisines: [],
      });
    }

    if (hasActiveFilters(filters) && suggestions.length < 3) {
      addIfMatches('clear-all-filters', 'Clear all filters', {
        ...filters,
        cuisineGroups: [],
        cuisines: [],
        timeBuckets: [],
        difficulties: [],
        courses: [],
        collectionId: null,
      });
    }

    // 2. If query itself had no matches even without filters, suggest actual catalogue alternatives
    if (suggestions.length === 0 && filters.query.trim().length > 0) {
      const tokens = tokenizeQuery(filters.query);
      for (const token of tokens) {
        if (token.length >= 3 && suggestions.length < 3) {
          addIfMatches(`try-token-${token}`, `Search for "${token}"`, {
            ...filters,
            query: token,
            cuisineGroups: [],
            cuisines: [],
            timeBuckets: [],
            difficulties: [],
            courses: [],
            collectionId: null,
          });
        }
      }

      if (suggestions.length < 3) {
        const topCuisines = indexedCuisines.slice(0, 3);
        for (const c of topCuisines) {
          if (suggestions.length >= 3) break;
          addIfMatches(`browse-cuisine-${c.cuisineDisplay}`, `Explore ${c.cuisineDisplay}`, {
            query: '',
            cuisineGroups: [],
            cuisines: [c.cuisineDisplay],
            timeBuckets: [],
            difficulties: [],
            courses: [],
            collectionId: null,
            sort: 'relevance',
          });
        }
      }
    }

    return suggestions.slice(0, 4);
  }

  return {
    facets,
    recipes,

    search(filters: DiscoveryFilterState): DiscoverySearchResult {
      const scored = runScoredFilter(filters);
      const sorted = sortScoredRecipes(scored, filters.sort);
      const recoverySuggestions = sorted.length === 0 ? buildRecoverySuggestions(filters) : [];

      return {
        recipes: sorted,
        totalCount: sorted.length,
        recoverySuggestions,
      };
    },

    getSuggestions(query: string): GroupedSearchSuggestions {
      const normQuery = normalizeSearchText(query);
      const queryTokens = tokenizeQuery(query);
      if (queryTokens.length === 0) {
        return { recipes: [], ingredients: [], cuisines: [] };
      }

      const matchedIngredients = resolveQueryIngredients(normQuery, queryTokens);

      // Top 5 recipe suggestions
      const recipeHits: ScoredRecipe[] = [];
      for (const entry of indexedRecipes) {
        const score = scoreRecipeForQuery(entry, normQuery, queryTokens, matchedIngredients);
        if (score > 0) {
          recipeHits.push({ recipe: entry.recipe, score });
        }
      }
      const topRecipes = sortScoredRecipes(recipeHits, 'relevance')
        .slice(0, MAX_RECIPE_SUGGESTIONS)
        .map((r) => ({
          recipeId: r.recipeId,
          name: r.name,
          cuisineDisplay: r.cuisineDisplay,
          totalTimeMins: r.totalTimeMins,
        }));

      // Top 4 ingredient suggestions
      const topIngredients: IngredientSuggestion[] = Array.from(matchedIngredients.entries())
        .map(([ingId, meta]) => {
          const ing = indexedIngredients.find((i) => i.ingredientId === ingId);
          if (!ing || ing.recipeCount === 0) return null;
          return {
            score: meta.score,
            suggestion: {
              ingredientId: ing.ingredientId,
              canonicalName: ing.canonicalName,
              matchedAlias: meta.matchedAlias,
              recipeCount: ing.recipeCount,
            },
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.suggestion.recipeCount - a.suggestion.recipeCount ||
            a.suggestion.canonicalName.localeCompare(b.suggestion.canonicalName),
        )
        .slice(0, MAX_INGREDIENT_SUGGESTIONS)
        .map((item) => item.suggestion);

      // Top 3 cuisine suggestions
      const topCuisines: CuisineSuggestion[] = indexedCuisines
        .map((c) => {
          let score = 0;
          if (c.normDisplay === normQuery) score = 120;
          else if (c.normDisplay.startsWith(normQuery)) score = 95;
          else {
            for (const qt of queryTokens) {
              for (const ct of c.tokens) {
                const res = matchToken(qt, ct);
                if (res.kind === 'exact') score = Math.max(score, 70);
                else if (res.kind === 'prefix') score = Math.max(score, 55);
                else if (res.kind === 'fuzzy') score = Math.max(score, 35);
              }
            }
          }
          return { score, cuisine: c };
        })
        .filter((item) => item.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.cuisine.recipeCount - a.cuisine.recipeCount ||
            a.cuisine.cuisineDisplay.localeCompare(b.cuisine.cuisineDisplay),
        )
        .slice(0, MAX_CUISINE_SUGGESTIONS)
        .map(({ cuisine }) => ({
          cuisineDisplay: cuisine.cuisineDisplay,
          cuisineGroup: cuisine.cuisineGroup,
          recipeCount: cuisine.recipeCount,
        }));

      return {
        recipes: topRecipes,
        ingredients: topIngredients,
        cuisines: topCuisines,
      };
    },
  };
}
