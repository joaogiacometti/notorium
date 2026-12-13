import {
  collectLookupTokens,
  hasSubstantiveFrontForSimilarity,
  type SimilarityToken,
  selectTokensForDfLookup,
  tokenizeForSimilarity,
} from "@/features/flashcards/similarity-tokens";

/**
 * Language-agnostic, deck-aware flashcard similarity.
 *
 * Raw character trigrams (`pg_trgm`) treat every word equally, so repeated
 * question frames ("O que é...", "What is...", "Qual a diferença entre...")
 * dominate short card fronts and trigger false matches across languages.
 *
 * Instead, each token is weighted by its inverse document frequency (IDF)
 * within the user's own active deck, blended with a mild length/salience prior
 * for very small decks. Whatever repeats across a user's cards — interrogatives
 * in any language, personal templates, or repeated LaTeX macros — loses weight
 * automatically, while rare subject terms decide the match.
 */

export {
  collectLookupTokens,
  hasSubstantiveFrontForSimilarity,
  type SimilarityToken,
  selectTokensForDfLookup,
  tokenizeForSimilarity,
};

export interface CorpusTokenStats {
  /** Total active flashcards owned by the user. */
  totalCards: number;
  /** Number of active flashcards whose target field contains each token key. */
  documentFrequencies: ReadonlyMap<string, number>;
}

/** Precomputed weights, norms, and token lookup index for one card face. */
export interface PreparedCardTokens {
  tokens: readonly SimilarityToken[];
  weights: readonly number[];
  distinctive: readonly boolean[];
  normSq: number;
  indexByKey: ReadonlyMap<string, number>;
}

// Smooths corpus size so tiny decks (N = 1..5) don't collapse every token's IDF
// to zero when df === N.
const SMOOTHING_PSEUDO_DOCS = 8;

// Deck size where corpus DF is trustworthy enough to judge whether a token is
// boilerplate on its own.
const RELIABLE_DF_MIN_CARDS = 6;

// Fraction of active cards at or above which a repeated token is treated as
// structural/deck boilerplate.
const DEFAULT_MAX_DISTINCTIVE_DF_RATIO = 0.2;

// Soft fuzzy matching only applies to longer alphabetic words so short distinct
// terms ("tcp"/"udp", "dna"/"rna", "mitose"/"meiose") never cross-match.
const SOFT_MATCH_MIN_LEN = 5;
const SOFT_MATCH_MIN_SIMILARITY = 0.65;

function tokenColdStartPrior(token: SimilarityToken): number {
  if (token.isCjk) {
    // Multi-char Han/Katakana content terms vs Hiragana/single-char particles.
    return token.isSalient ? 1 : 0.25;
  }
  // Technical acronyms, mixed-case identifiers, digits, and math commands
  // ("TCP", "DNS", "H2O", "\sin") almost always identify the recall target
  // rather than question boilerplate.
  if (token.isSalient) return 1.25;
  const len = token.key.length;
  if (len <= 1) return 0.1;
  if (len === 2) return 0.2;
  if (len === 3) return 0.35;
  if (len === 4) return 0.65;
  return 1;
}

function tokenWeight(token: SimilarityToken, stats: CorpusTokenStats): number {
  const n = Math.max(stats.totalCards, 0);
  const rawDf = stats.documentFrequencies.get(token.key) ?? 0;
  // Treat the query/card itself as 1 observation when unseen so unseen tokens
  // aren't artificially inflated above hapax legomena in tiny decks.
  const effectiveDf = Math.max(rawDf, 1);
  const smoothN = n + SMOOTHING_PSEUDO_DOCS;
  const idf = Math.log((smoothN + 1) / (effectiveDf + 1));
  const freqRatio = Math.min(rawDf / smoothN, 1);
  const attenuation = (1 - freqRatio) ** 2;

  return tokenColdStartPrior(token) * idf * attenuation;
}

function isDistinctiveToken(
  token: SimilarityToken,
  stats: CorpusTokenStats,
  maxDfRatio = DEFAULT_MAX_DISTINCTIVE_DF_RATIO,
): boolean {
  const n = stats.totalCards;
  const df = stats.documentFrequencies.get(token.key) ?? 0;

  // A token in only 2-3 cards of a small deck may be the exact duplicate group
  // we want to find; require enough occurrences before treating DF ratio as
  // boilerplate.
  const minBoilerplateDf = !token.isSalient && token.key.length <= 4 ? 3 : 4;
  if (
    n >= RELIABLE_DF_MIN_CARDS &&
    df >= minBoilerplateDf &&
    df / n >= maxDfRatio
  ) {
    return false;
  }

  // Even in tiny decks (2..5 cards), a short non-salient word repeating across
  // at least 40% of cards is already a repeated question frame.
  if (
    !token.isSalient &&
    token.key.length <= 4 &&
    n >= 2 &&
    df >= 2 &&
    df / n >= 0.4
  ) {
    return false;
  }

  if (token.isSalient) return true;
  if (token.isCjk) return false; // Hiragana / single-char Han
  return token.key.length >= 4;
}

/**
 * Precompute weights, distinctive flags, L2 norm, and key lookup index once
 * per card so batch/ranking comparisons avoid redundant IDF work.
 */
export function prepareCardTokens(
  tokens: readonly SimilarityToken[],
  stats: CorpusTokenStats,
  maxDfRatio = DEFAULT_MAX_DISTINCTIVE_DF_RATIO,
): PreparedCardTokens {
  const weights: number[] = [];
  const distinctive: boolean[] = [];
  const indexByKey = new Map<string, number>();
  let normSq = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const w = tokenWeight(token, stats);
    weights.push(w);
    distinctive.push(isDistinctiveToken(token, stats, maxDfRatio));
    indexByKey.set(token.key, i);
    normSq += w * w;
  }

  return { tokens, weights, distinctive, normSq, indexByKey };
}

/**
 * Pick the highest-weight tokens to use as Postgres candidate-retrieval keys,
 * dropping boilerplate tokens so `LIMIT` pools are never crowded out.
 */
export function selectInformativeTokens(
  tokens: readonly SimilarityToken[],
  stats: CorpusTokenStats,
  maxCount: number,
  maxDfRatio = DEFAULT_MAX_DISTINCTIVE_DF_RATIO,
): SimilarityToken[] {
  return tokens
    .filter((token) => isDistinctiveToken(token, stats, maxDfRatio))
    .map((token) => ({ token, weight: tokenWeight(token, stats) }))
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxCount)
    .map(({ token }) => token);
}

function paddedTrigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const set = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i += 1) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

function trigramJaccard(a: string, b: string): number {
  const setA = paddedTrigrams(a);
  const setB = paddedTrigrams(b);
  let shared = 0;
  for (const gram of setA) {
    if (setB.has(gram)) shared += 1;
  }
  const union = setA.size + setB.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Bounded Damerau-Levenshtein check: returns true iff edit distance <= maxEdits. */
function isWithinEditDistance(a: string, b: string, maxEdits: number): boolean {
  if (Math.abs(a.length - b.length) > maxEdits) return false;
  const m = a.length;
  const n = b.length;
  const prev2 = new Array<number>(n + 1).fill(0);
  const prev = new Array<number>(n + 1).fill(0);
  const curr = new Array<number>(n + 1).fill(0);

  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxEdits) return false;
    for (let j = 0; j <= n; j += 1) {
      prev2[j] = prev[j];
      prev[j] = curr[j];
    }
  }
  return prev[n] <= maxEdits;
}

/**
 * Conservative fuzzy match between two distinct longer alphabetic tokens:
 * catches plurals ("mitocondria"/"mitocondrias"), single typos
 * ("mitocondira"/"mitocondria"), and close cognates
 * ("mitocondria"/"mitochondria"), while rejecting sibling terms like
 * "mitose"/"meiose".
 */
function softTokenSimilarity(a: SimilarityToken, b: SimilarityToken): number {
  if (a.isCjk || b.isCjk) return 0;
  const minLen = Math.min(a.key.length, b.key.length);
  const maxLen = Math.max(a.key.length, b.key.length);
  if (minLen < SOFT_MATCH_MIN_LEN) return 0;
  if (a.key[0] !== b.key[0]) return 0;

  if (
    (a.key.startsWith(b.key) || b.key.startsWith(a.key)) &&
    maxLen - minLen <= 2
  ) {
    return 0.9;
  }

  if (isWithinEditDistance(a.key, b.key, 1)) {
    return 0.85;
  }

  if (minLen >= 8 && isWithinEditDistance(a.key, b.key, 2)) {
    const jaccard = trigramJaccard(a.key, b.key);
    if (jaccard >= SOFT_MATCH_MIN_SIMILARITY) {
      return Math.min(0.85, jaccard + 0.15);
    }
  }

  return 0;
}

/**
 * Score two precomputed card faces in `[0, 1]` using a geometric blend of
 * IDF-weighted cosine and Tanimoto (L2 Jaccard) with conservative soft matching
 * on longer tokens, gated by requiring at least one distinctive token match.
 */
export function scorePreparedSimilarity(
  a: PreparedCardTokens,
  b: PreparedCardTokens,
): number {
  if (a.normSq === 0 || b.normSq === 0) return 0;

  const matchedB = new Set<number>();
  const unmatchedA: number[] = [];
  let dot = 0;
  let hasDistinctiveMatch = false;

  for (let i = 0; i < a.tokens.length; i += 1) {
    const j = b.indexByKey.get(a.tokens[i].key);
    if (j !== undefined) {
      dot += a.weights[i] * b.weights[j];
      matchedB.add(j);
      if (a.distinctive[i] || b.distinctive[j]) {
        hasDistinctiveMatch = true;
      }
    } else if (
      !a.tokens[i].isCjk &&
      a.tokens[i].key.length >= SOFT_MATCH_MIN_LEN
    ) {
      unmatchedA.push(i);
    }
  }

  if (unmatchedA.length > 0 && matchedB.size < b.tokens.length) {
    const pairs: Array<{ i: number; j: number; sim: number }> = [];
    for (const i of unmatchedA) {
      for (let j = 0; j < b.tokens.length; j += 1) {
        if (matchedB.has(j)) continue;
        const sim = softTokenSimilarity(a.tokens[i], b.tokens[j]);
        if (sim > 0) pairs.push({ i, j, sim });
      }
    }
    pairs.sort((x, y) => y.sim - x.sim);
    const usedA = new Set<number>();
    const usedB = new Set<number>();
    for (const { i, j, sim } of pairs) {
      if (usedA.has(i) || usedB.has(j)) continue;
      usedA.add(i);
      usedB.add(j);
      dot += sim * a.weights[i] * b.weights[j];
      if (a.distinctive[i] || b.distinctive[j]) {
        hasDistinctiveMatch = true;
      }
    }
  }

  if (!hasDistinctiveMatch) return 0;

  const cosine = dot / Math.sqrt(a.normSq * b.normSq);
  const tanimotoDenom = a.normSq + b.normSq - dot;
  const tanimoto = tanimotoDenom > 0 ? dot / tanimotoDenom : 0;
  const blended = Math.sqrt(Math.max(0, cosine) * Math.max(0, tanimoto));
  return Math.min(1, Math.max(0, blended));
}

/** Score two tokenized texts against `stats` in `[0, 1]`. */
export function scoreTokenizedSimilarity(
  tokensA: readonly SimilarityToken[],
  tokensB: readonly SimilarityToken[],
  stats: CorpusTokenStats,
  maxDfRatio = DEFAULT_MAX_DISTINCTIVE_DF_RATIO,
): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  return scorePreparedSimilarity(
    prepareCardTokens(tokensA, stats, maxDfRatio),
    prepareCardTokens(tokensB, stats, maxDfRatio),
  );
}

/**
 * Rank candidate cards against a query text, filtering below `minScore` and
 * returning at most `limit` closest matches first.
 */
export function rankSimilarCandidates<T>(
  queryTokens: readonly SimilarityToken[],
  candidates: readonly T[],
  getCandidateTokens: (item: T) => readonly SimilarityToken[],
  stats: CorpusTokenStats,
  options: { minScore: number; limit: number; maxDistinctiveDfRatio?: number },
): Array<{ item: T; score: number }> {
  const preparedQuery = prepareCardTokens(
    queryTokens,
    stats,
    options.maxDistinctiveDfRatio,
  );
  if (preparedQuery.normSq === 0) return [];

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of candidates) {
    const preparedCandidate = prepareCardTokens(
      getCandidateTokens(item),
      stats,
      options.maxDistinctiveDfRatio,
    );
    const score = scorePreparedSimilarity(preparedQuery, preparedCandidate);
    if (score >= options.minScore) {
      scored.push({ item, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, options.limit);
}

/**
 * Combine front and back similarity for AI triage candidate selection:
 * a strong front match, a strong back match (different wording for the same
 * answer), or a moderate match on both faces surfaces the candidate to the LLM.
 */
export function combineTriageFaceScores(
  frontScore: number,
  backScore: number,
): number {
  return Math.min(
    1,
    Math.max(frontScore, backScore * 0.85, frontScore * 0.7 + backScore * 0.55),
  );
}
