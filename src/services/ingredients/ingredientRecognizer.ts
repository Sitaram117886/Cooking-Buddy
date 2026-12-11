import {
  damerauLevenshteinBounded,
  matchToken,
  maxFuzzyDistance,
  normalizeSearchText,
  tokenizeQuery,
} from '@/services/search/normalizeQuery';
import type {
  CatalogueAmbiguousTerm,
  CatalogueIngredientCategory,
  CatalogueIngredientDictionary,
  CatalogueIngredientEntry,
  CatalogueNormalizationMappings,
} from '@/types/catalogue';

export interface SelectedIngredient {
  readonly selectionId: string;
  readonly kind: 'canonical' | 'manual';
  readonly ingredientId: string | null;
  readonly displayName: string;
  readonly normalizedKey: string;
  readonly matchedAlias: string | null;
  readonly categoryId: string | null;
  /** Raw user-entered quantity text preserved across Quick/Detailed mode switches (S5-D3). */
  readonly quantityInput: string;
  /** Parsed positive finite quantity when valid, otherwise null. */
  readonly quantity: number | null;
  /** Selected measurement unit key (e.g. 'g', 'cup', 'count') or null when unspecified. */
  readonly unit: string | null;
}

export interface IngredientCandidate {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly categoryId: string;
  readonly distinctFrom: readonly string[];
}

export interface AmbiguousIngredientResolution {
  readonly term: string;
  readonly normalizedTerm: string;
  readonly reason: string;
  readonly handlingPolicy: string;
  readonly originalInput: string;
  readonly candidates: readonly IngredientCandidate[];
}

export interface IngredientSuggestionItem {
  readonly ingredientId: string;
  readonly canonicalName: string;
  readonly categoryId: string;
  readonly matchedAlias: string | null;
  readonly language: string;
  readonly matchKind: 'exact' | 'prefix' | 'fuzzy';
  readonly score: number;
}

export interface IngredientSuggestionResult {
  readonly ambiguous: AmbiguousIngredientResolution | null;
  readonly suggestions: readonly IngredientSuggestionItem[];
}

export type IngredientInputResolution =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'exact';
      readonly ingredient: IngredientCandidate;
      readonly matchedAlias: string | null;
      readonly language: string;
      readonly originalInput: string;
    }
  | {
      readonly kind: 'ambiguous';
      readonly resolution: AmbiguousIngredientResolution;
    }
  | {
      readonly kind: 'unrecognized';
      readonly originalInput: string;
      readonly normalizedKey: string;
      readonly suggestions: readonly IngredientSuggestionItem[];
    };

export interface CategoryWithIngredients {
  readonly category: CatalogueIngredientCategory;
  readonly ingredients: readonly CatalogueIngredientEntry[];
}

export interface DuplicateCheckResult {
  readonly isDuplicate: boolean;
  readonly existing: SelectedIngredient | null;
}

export interface IngredientRecognizer {
  readonly categories: readonly CategoryWithIngredients[];
  getById(ingredientId: string): CatalogueIngredientEntry | undefined;
  resolveInput(rawInput: string): IngredientInputResolution;
  getSuggestions(rawQuery: string, limit?: number): IngredientSuggestionResult;
  createCanonicalSelection(
    ingredientId: string,
    matchedAlias?: string | null,
  ): SelectedIngredient | null;
  createManualSelection(rawInput: string): SelectedIngredient | null;
  checkDuplicate(
    selected: readonly SelectedIngredient[],
    candidate: Pick<SelectedIngredient, 'kind' | 'ingredientId' | 'normalizedKey'>,
  ): DuplicateCheckResult;
}

/**
 * Generates conservative English singular/plural lookup variants for a single
 * normalized phrase. Never used to override an exact alias or ambiguous term.
 */
export function generatePluralSingularVariants(normalizedPhrase: string): string[] {
  const trimmed = normalizedPhrase.trim();
  if (!trimmed || trimmed.length < 3) {
    return [];
  }

  const words = trimmed.split(' ');
  const last = words[words.length - 1]!;
  const prefix = words.slice(0, -1).join(' ');
  const join = (word: string) => (prefix ? `${prefix} ${word}` : word);
  const variants = new Set<string>();

  // Singularize common English endings conservatively
  if (last.endsWith('ies') && last.length > 4) {
    variants.add(join(`${last.slice(0, -3)}y`));
    variants.add(join(`${last.slice(0, -2)}`)); // e.g., chillies -> chilli
  } else if (last.endsWith('ves') && last.length > 4) {
    variants.add(join(`${last.slice(0, -3)}f`)); // leaves -> leaf
  } else if (last.endsWith('oes') && last.length > 4) {
    variants.add(join(last.slice(0, -2))); // tomatoes -> tomato, potatoes -> potato
  } else if (/(?:ch|sh|x|z)es$/.test(last) && last.length > 4) {
    variants.add(join(last.slice(0, -2))); // peaches -> peach
  } else if (last.endsWith('es') && last.length > 4) {
    variants.add(join(last.slice(0, -1))); // olives -> olive
    variants.add(join(last.slice(0, -2)));
  } else if (last.endsWith('s') && !last.endsWith('ss') && last.length > 3) {
    variants.add(join(last.slice(0, -1))); // onions -> onion, carrots -> carrot
  }

  // Pluralize conservatively for lookup against plural-stored aliases (e.g. "oat" -> "oats", "pea" -> "peas", "curry leaf" -> "curry leaves")
  if (!last.endsWith('s')) {
    variants.add(join(`${last}s`));
    if (last.endsWith('f') && last.length > 3) {
      variants.add(join(`${last.slice(0, -1)}ves`)); // leaf -> leaves
    } else if (last.endsWith('y') && last.length > 3) {
      variants.add(join(`${last.slice(0, -1)}ies`));
    } else if (last.endsWith('i') && last.length > 3) {
      variants.add(join(`${last}es`)); // chilli -> chillies
    } else if (last.endsWith('o') && last.length > 3) {
      variants.add(join(`${last}es`)); // tomato -> tomatoes
    }
  }

  variants.delete(trimmed);
  return Array.from(variants);
}

interface AliasEntry {
  readonly normalized: string;
  readonly display: string;
  readonly language: string;
  readonly isCanonical: boolean;
  readonly tokens: readonly string[];
}

interface IndexedIngredientEntry {
  readonly entry: CatalogueIngredientEntry;
  readonly normCanonical: string;
  readonly canonicalTokens: readonly string[];
  readonly aliases: readonly AliasEntry[];
  readonly distinctFromSet: ReadonlySet<string>;
}

const DEFAULT_SUGGESTION_LIMIT = 8;

/**
 * Pure, deterministic ingredient recognizer (Blueprint §5.3, §7.1; Decisions S5-D6).
 *
 * Reuses Stage 4 query normalization and bounded Damerau-Levenshtein matching.
 * Preserves distinct culinary identities, surfaces ambiguous terms without
 * auto-selecting, and retains unknown manual entries untouched.
 */
export function createIngredientRecognizer(
  dictionary: CatalogueIngredientDictionary,
  normalization: CatalogueNormalizationMappings,
): IngredientRecognizer {
  const byId = new Map<string, CatalogueIngredientEntry>();
  for (const ing of dictionary.ingredients) {
    byId.set(ing.ingredientId, ing);
  }

  // Build ambiguous term lookup
  const ambiguousByNorm = new Map<string, CatalogueAmbiguousTerm>();
  for (const amb of normalization.ambiguousOrCompoundTerms) {
    const norm = normalizeSearchText(amb.normalizedTerm);
    if (norm) {
      ambiguousByNorm.set(norm, amb);
    }
  }

  // Build exact alias lookup (normalizedAlias -> ingredientId + display/language)
  const exactAliasMap = new Map<
    string,
    { ingredientId: string; displayAlias: string; language: string; isCanonical: boolean }
  >();
  const aliasesByIngId = new Map<string, AliasEntry[]>();

  for (const mapping of normalization.aliasToIngredient) {
    const norm = normalizeSearchText(mapping.normalizedAlias);
    if (!norm || !byId.has(mapping.ingredientId)) {
      continue;
    }
    if (!exactAliasMap.has(norm)) {
      exactAliasMap.set(norm, {
        ingredientId: mapping.ingredientId,
        displayAlias: mapping.displayAlias,
        language: mapping.language,
        isCanonical: mapping.isCanonical,
      });
    }
    const list = aliasesByIngId.get(mapping.ingredientId) ?? [];
    list.push({
      normalized: norm,
      display: mapping.displayAlias,
      language: mapping.language,
      isCanonical: mapping.isCanonical,
      tokens: tokenizeQuery(norm),
    });
    aliasesByIngId.set(mapping.ingredientId, list);
  }

  const indexed: IndexedIngredientEntry[] = dictionary.ingredients.map((entry) => {
    const normCanonical = normalizeSearchText(entry.canonicalName);
    if (normCanonical && !exactAliasMap.has(normCanonical)) {
      exactAliasMap.set(normCanonical, {
        ingredientId: entry.ingredientId,
        displayAlias: entry.canonicalName,
        language: entry.primaryLanguage,
        isCanonical: true,
      });
    }
    return {
      entry,
      normCanonical,
      canonicalTokens: tokenizeQuery(entry.canonicalName),
      aliases: aliasesByIngId.get(entry.ingredientId) ?? [],
      distinctFromSet: new Set(entry.distinctFrom),
    };
  });

  // Build ordered categories strictly from dictionary.categories (zero invented categories)
  const ingredientsByCategory = new Map<string, CatalogueIngredientEntry[]>();
  for (const ing of dictionary.ingredients) {
    const bucket = ingredientsByCategory.get(ing.categoryId) ?? [];
    bucket.push(ing);
    ingredientsByCategory.set(ing.categoryId, bucket);
  }
  const categories: CategoryWithIngredients[] = dictionary.categories.map((category) => ({
    category,
    ingredients: (ingredientsByCategory.get(category.categoryId) ?? [])
      .slice()
      .sort((a, b) => a.canonicalName.localeCompare(b.canonicalName)),
  }));

  function toCandidate(entry: CatalogueIngredientEntry): IngredientCandidate {
    return {
      ingredientId: entry.ingredientId,
      canonicalName: entry.canonicalName,
      categoryId: entry.categoryId,
      distinctFrom: entry.distinctFrom,
    };
  }

  function buildAmbiguousResolution(
    amb: CatalogueAmbiguousTerm,
    originalInput: string,
  ): AmbiguousIngredientResolution {
    const candidates: IngredientCandidate[] = [];
    for (const candidateId of amb.candidateIngredientIds) {
      const ing = byId.get(candidateId);
      if (ing) {
        candidates.push(toCandidate(ing));
      }
    }
    return {
      term: amb.term,
      normalizedTerm: amb.normalizedTerm,
      reason: amb.reason,
      handlingPolicy: amb.handlingPolicy,
      originalInput,
      candidates,
    };
  }

  function findAmbiguousMatch(normQuery: string): CatalogueAmbiguousTerm | null {
    const direct = ambiguousByNorm.get(normQuery);
    if (direct) {
      return direct;
    }
    for (const variant of generatePluralSingularVariants(normQuery)) {
      const hit = ambiguousByNorm.get(variant);
      if (hit) {
        return hit;
      }
    }
    return null;
  }

  function findExactOrPluralAlias(normQuery: string): {
    ingredientId: string;
    displayAlias: string;
    language: string;
    isCanonical: boolean;
  } | null {
    const direct = exactAliasMap.get(normQuery);
    if (direct) {
      return direct;
    }
    for (const variant of generatePluralSingularVariants(normQuery)) {
      const hit = exactAliasMap.get(variant);
      if (hit) {
        return hit;
      }
    }
    return null;
  }

  function getSuggestions(
    rawQuery: string,
    limit: number = DEFAULT_SUGGESTION_LIMIT,
  ): IngredientSuggestionResult {
    const trimmed = rawQuery.trim();
    const normQuery = normalizeSearchText(trimmed);
    if (!normQuery) {
      return { ambiguous: null, suggestions: [] };
    }

    const ambiguousTerm = findAmbiguousMatch(normQuery);
    const ambiguous = ambiguousTerm ? buildAmbiguousResolution(ambiguousTerm, trimmed) : null;

    // If the query is an exact ambiguous term (e.g. "dhaniya", "coriander", "lal mirch", "oil"),
    // surface its explicit candidates first without silently auto-picking one.
    if (ambiguous) {
      const candidateSuggestions: IngredientSuggestionItem[] = ambiguous.candidates.map(
        (candidate, idx) => ({
          ingredientId: candidate.ingredientId,
          canonicalName: candidate.canonicalName,
          categoryId: candidate.categoryId,
          matchedAlias: ambiguous.term,
          language: 'en',
          matchKind: 'exact',
          score: 110 - idx,
        }),
      );
      return {
        ambiguous,
        suggestions: candidateSuggestions.slice(0, limit),
      };
    }

    const queryTokens = tokenizeQuery(normQuery);
    const pluralVariants = generatePluralSingularVariants(normQuery);
    const exactHit = findExactOrPluralAlias(normQuery);
    const exactEntry = exactHit ? byId.get(exactHit.ingredientId) : undefined;
    const excludedDistinctIds = new Set<string>(exactEntry?.distinctFrom ?? []);

    const scored: IngredientSuggestionItem[] = [];

    for (const item of indexed) {
      // Never suggest distinctFrom counterparts when an exact unambiguous ingredient was typed
      if (
        exactEntry &&
        item.entry.ingredientId !== exactEntry.ingredientId &&
        excludedDistinctIds.has(item.entry.ingredientId)
      ) {
        continue;
      }

      let bestScore = 0;
      let bestMatchKind: 'exact' | 'prefix' | 'fuzzy' = 'fuzzy';
      let bestAlias: string | null = null;
      let bestLanguage = item.entry.primaryLanguage;

      // 1. Exact canonical or exact/plural alias match
      if (exactHit && exactHit.ingredientId === item.entry.ingredientId) {
        bestScore = 140;
        bestMatchKind = 'exact';
        bestAlias =
          normalizeSearchText(item.entry.canonicalName) !== normQuery
            ? exactHit.displayAlias
            : null;
        bestLanguage = exactHit.language;
      }

      // 2. Prefix match on canonical name
      if (bestScore < 110 && normQuery.length >= 2 && item.normCanonical.startsWith(normQuery)) {
        bestScore = 110;
        bestMatchKind = 'prefix';
        bestAlias = null;
        bestLanguage = item.entry.primaryLanguage;
      }

      // 3. Prefix match on any alias (English / Hindi / regional)
      for (const alias of item.aliases) {
        if (normQuery.length >= 2 && alias.normalized.startsWith(normQuery)) {
          const score = alias.isCanonical ? 110 : 102;
          if (score > bestScore) {
            bestScore = score;
            bestMatchKind = 'prefix';
            bestAlias =
              normalizeSearchText(item.entry.canonicalName) !== alias.normalized
                ? alias.display
                : null;
            bestLanguage = alias.language;
          }
        }
      }

      // 4. Multi-token / per-token exact, prefix, or conservative fuzzy match across canonical + aliases
      if (bestScore < 95 && queryTokens.length > 0) {
        const candidateLists: Array<{
          tokens: readonly string[];
          normalized: string;
          display: string | null;
          language: string;
        }> = [
          {
            tokens: item.canonicalTokens,
            normalized: item.normCanonical,
            display: null,
            language: item.entry.primaryLanguage,
          },
          ...item.aliases.map((a) => ({
            tokens: a.tokens,
            normalized: a.normalized,
            display:
              normalizeSearchText(item.entry.canonicalName) !== a.normalized ? a.display : null,
            language: a.language,
          })),
        ];

        for (const cand of candidateLists) {
          // Check whole-phrase conservative fuzzy distance (e.g. "pottao" -> "potato", "capscium" -> "capsicum")
          const phraseThreshold = maxFuzzyDistance(normQuery.length);
          if (phraseThreshold > 0 && cand.normalized.length >= 3) {
            const phraseDist = damerauLevenshteinBounded(
              normQuery,
              cand.normalized,
              phraseThreshold,
            );
            if (phraseDist <= phraseThreshold) {
              const phraseScore = 88 - phraseDist * 10;
              if (phraseScore > bestScore) {
                bestScore = phraseScore;
                bestMatchKind = 'fuzzy';
                bestAlias = cand.display;
                bestLanguage = cand.language;
              }
            }
          }

          // Check all query tokens matched against candidate tokens
          let allMatched = true;
          let tokenTotal = 0;
          let sawFuzzy = false;
          let sawPrefix = false;

          for (const qTok of queryTokens) {
            let bestTokScore = 0;
            let bestTokKind: 'exact' | 'prefix' | 'fuzzy' | 'none' = 'none';

            // Try token directly and singular/plural variants
            const variants = [qTok, ...generatePluralSingularVariants(qTok)];
            for (const cTok of cand.tokens) {
              for (const vTok of variants) {
                const res = matchToken(vTok, cTok);
                if (res.kind === 'exact' && bestTokScore < 30) {
                  bestTokScore = 30;
                  bestTokKind = 'exact';
                } else if (res.kind === 'prefix' && bestTokScore < 22) {
                  bestTokScore = 22;
                  bestTokKind = 'prefix';
                } else if (res.kind === 'fuzzy') {
                  const s = res.distance === 1 ? 15 : 9;
                  if (s > bestTokScore) {
                    bestTokScore = s;
                    bestTokKind = 'fuzzy';
                  }
                }
              }
            }

            if (bestTokKind === 'none') {
              allMatched = false;
              break;
            }
            if (bestTokKind === 'fuzzy') sawFuzzy = true;
            if (bestTokKind === 'prefix') sawPrefix = true;
            tokenTotal += bestTokScore;
          }

          if (allMatched && tokenTotal > 0) {
            // Normalize score below exact/prefix full-phrase hits; penalize extra unmatched tokens slightly
            const extraTokens = Math.max(0, cand.tokens.length - queryTokens.length);
            const computed = Math.min(
              94,
              48 + Math.round(tokenTotal / queryTokens.length) * 1.4 - extraTokens * 3,
            );
            if (computed > bestScore) {
              bestScore = computed;
              bestMatchKind = sawFuzzy ? 'fuzzy' : sawPrefix ? 'prefix' : 'exact';
              bestAlias = cand.display;
              bestLanguage = cand.language;
            }
          }
        }
      }

      // 5. Plural variant prefix check if nothing matched yet
      if (bestScore === 0 && pluralVariants.length > 0) {
        for (const variant of pluralVariants) {
          if (variant.length >= 2 && item.normCanonical.startsWith(variant)) {
            bestScore = 92;
            bestMatchKind = 'prefix';
            bestAlias = null;
            bestLanguage = item.entry.primaryLanguage;
            break;
          }
        }
      }

      if (bestScore > 0) {
        scored.push({
          ingredientId: item.entry.ingredientId,
          canonicalName: item.entry.canonicalName,
          categoryId: item.entry.categoryId,
          matchedAlias: bestAlias,
          language: bestLanguage,
          matchKind: bestMatchKind,
          score: bestScore,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.canonicalName.localeCompare(b.canonicalName));

    return {
      ambiguous: null,
      suggestions: scored.slice(0, limit),
    };
  }

  function resolveInput(rawInput: string): IngredientInputResolution {
    const trimmed = rawInput.trim();
    const normQuery = normalizeSearchText(trimmed);
    if (!normQuery) {
      return { kind: 'empty' };
    }

    // 1. Ambiguous terms NEVER auto-resolve (Blueprint §7.1, S5-D6)
    const amb = findAmbiguousMatch(normQuery);
    if (amb) {
      return {
        kind: 'ambiguous',
        resolution: buildAmbiguousResolution(amb, trimmed),
      };
    }

    // 2. Exact canonical name, exact alias, or safe singular/plural variant
    const exactHit = findExactOrPluralAlias(normQuery);
    if (exactHit) {
      const entry = byId.get(exactHit.ingredientId);
      if (entry) {
        const matchedAlias =
          normalizeSearchText(entry.canonicalName) !== normQuery ? exactHit.displayAlias : null;
        return {
          kind: 'exact',
          ingredient: toCandidate(entry),
          matchedAlias,
          language: exactHit.language,
          originalInput: trimmed,
        };
      }
    }

    // 3. Unrecognized manual ingredient — preserve user text, attach optional suggestions only
    const { suggestions } = getSuggestions(trimmed, 5);
    return {
      kind: 'unrecognized',
      originalInput: trimmed,
      normalizedKey: normQuery,
      suggestions,
    };
  }

  function createCanonicalSelection(
    ingredientId: string,
    matchedAlias: string | null = null,
  ): SelectedIngredient | null {
    const entry = byId.get(ingredientId);
    if (!entry) {
      return null;
    }
    return {
      selectionId: entry.ingredientId,
      kind: 'canonical',
      ingredientId: entry.ingredientId,
      displayName: entry.canonicalName,
      normalizedKey: normalizeSearchText(entry.canonicalName),
      matchedAlias:
        matchedAlias &&
        normalizeSearchText(matchedAlias) !== normalizeSearchText(entry.canonicalName)
          ? matchedAlias
          : null,
      categoryId: entry.categoryId,
      quantityInput: '',
      quantity: null,
      unit: null,
    };
  }

  function createManualSelection(rawInput: string): SelectedIngredient | null {
    const trimmed = rawInput.trim();
    const normalizedKey = normalizeSearchText(trimmed);
    if (!normalizedKey) {
      return null;
    }
    return {
      selectionId: `manual:${normalizedKey}`,
      kind: 'manual',
      ingredientId: null,
      displayName: trimmed,
      normalizedKey,
      matchedAlias: null,
      categoryId: null,
      quantityInput: '',
      quantity: null,
      unit: null,
    };
  }

  function checkDuplicate(
    selected: readonly SelectedIngredient[],
    candidate: Pick<SelectedIngredient, 'kind' | 'ingredientId' | 'normalizedKey'>,
  ): DuplicateCheckResult {
    for (const existing of selected) {
      if (
        candidate.kind === 'canonical' &&
        existing.kind === 'canonical' &&
        candidate.ingredientId !== null &&
        existing.ingredientId === candidate.ingredientId
      ) {
        return { isDuplicate: true, existing };
      }
      if (
        candidate.kind === 'manual' &&
        existing.kind === 'manual' &&
        existing.normalizedKey === candidate.normalizedKey
      ) {
        return { isDuplicate: true, existing };
      }
    }
    return { isDuplicate: false, existing: null };
  }

  return {
    categories,
    getById: (id) => byId.get(id),
    resolveInput,
    getSuggestions,
    createCanonicalSelection,
    createManualSelection,
    checkDuplicate,
  };
}
