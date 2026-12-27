/**
 * Query normalization and bounded Damerau-Levenshtein matching utilities
 * for the zero-dependency deterministic Stage 4 search engine (S4-D2).
 */

export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function tokenizeQuery(input: string): string[] {
  const normalized = normalizeSearchText(input);
  if (!normalized) {
    return [];
  }
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalized.split(' ')) {
    if (part.length > 0 && !seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

/**
 * Approved bounded Damerau-Levenshtein thresholds (STAGE_4_IMPLEMENTATION_PLAN Unit 2):
 * - length <= 3: exact/prefix only (0 edit distance)
 * - length 4..6: max distance 1
 * - length >= 7: max distance 2
 */
export function maxFuzzyDistance(tokenLength: number): number {
  if (tokenLength <= 3) return 0;
  if (tokenLength <= 6) return 1;
  return 2;
}

/**
 * Computes optimal string alignment (restricted Damerau-Levenshtein) distance
 * with early exit once every cell in a row exceeds `maxDist`.
 */
export function damerauLevenshteinBounded(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) {
    return maxDist + 1;
  }
  if (lenA === 0) return lenB <= maxDist ? lenB : maxDist + 1;
  if (lenB === 0) return lenA <= maxDist ? lenA : maxDist + 1;

  const width = lenB + 1;
  const prev2 = new Int16Array(width);
  let prev1 = new Int16Array(width);
  let curr = new Int16Array(width);

  for (let j = 0; j <= lenB; j++) {
    prev1[j] = j;
  }

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = i;
    const chA = a.charCodeAt(i - 1);

    for (let j = 1; j <= lenB; j++) {
      const chB = b.charCodeAt(j - 1);
      const cost = chA === chB ? 0 : 1;
      let val = Math.min(
        prev1[j]! + 1, // deletion
        curr[j - 1]! + 1, // insertion
        prev1[j - 1]! + cost, // substitution
      );

      if (i > 1 && j > 1 && chA === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === chB) {
        const trans = prev2[j - 2]! + 1;
        if (trans < val) {
          val = trans;
        }
      }

      curr[j] = val;
      if (val < rowMin) {
        rowMin = val;
      }
    }

    if (rowMin > maxDist) {
      return maxDist + 1;
    }

    prev2.set(prev1);
    const tmp = prev1;
    prev1 = curr;
    curr = tmp;
  }

  return prev1[lenB]!;
}

export interface TokenMatchResult {
  readonly kind: 'exact' | 'prefix' | 'fuzzy' | 'none';
  readonly distance: number;
}

export function matchToken(queryToken: string, candidateToken: string): TokenMatchResult {
  if (queryToken === candidateToken) {
    return { kind: 'exact', distance: 0 };
  }
  if (queryToken.length >= 2 && candidateToken.startsWith(queryToken)) {
    return { kind: 'prefix', distance: 0 };
  }
  const threshold = maxFuzzyDistance(queryToken.length);
  if (threshold > 0 && candidateToken.length >= 3) {
    const dist = damerauLevenshteinBounded(queryToken, candidateToken, threshold);
    if (dist <= threshold) {
      return { kind: 'fuzzy', distance: dist };
    }
  }
  return { kind: 'none', distance: threshold + 1 };
}
