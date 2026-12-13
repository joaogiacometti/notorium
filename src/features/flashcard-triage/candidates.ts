import {
  type CorpusTokenStats,
  combineTriageFaceScores,
  prepareCardTokens,
  type SimilarityToken,
  scorePreparedSimilarity,
  tokenizeForSimilarity,
} from "@/features/flashcards/similarity";
import { LIMITS } from "@/lib/config/limits";

export interface TriageCandidateFaces {
  id: string;
  frontText: string;
  backText: string;
}

export interface TokenizedTriageCard<T extends TriageCandidateFaces> {
  row: T;
  frontTokens: SimilarityToken[];
  backTokens: SimilarityToken[];
}

export function tokenizeTriageCards<T extends TriageCandidateFaces>(
  rows: readonly T[],
): TokenizedTriageCard<T>[] {
  return rows.map((row) => ({
    row,
    frontTokens: tokenizeForSimilarity(row.frontText),
    backTokens: tokenizeForSimilarity(row.backText),
  }));
}

/**
 * Select the best duplicate candidates from the rest of the library for each
 * batch card, using deck-IDF scoring on both front and back faces.
 *
 * Returns a deduplicated list ordered by each candidate's strongest match
 * against any batch card, capped at `LIMITS.flashcardTriageCandidatesPerCard`
 * per batch card.
 */
export function selectTriageDuplicateCandidates<T extends TriageCandidateFaces>(
  batchCards: readonly TokenizedTriageCard<T>[],
  libraryCards: readonly TokenizedTriageCard<T>[],
  frontStats: CorpusTokenStats,
  backStats: CorpusTokenStats,
  options: {
    perCardLimit?: number;
    minScore?: number;
  } = {},
): T[] {
  if (batchCards.length === 0 || libraryCards.length === 0) return [];

  const perCardLimit =
    options.perCardLimit ?? LIMITS.flashcardTriageCandidatesPerCard;
  const minScore = options.minScore ?? LIMITS.flashcardTriageCandidateMinScore;

  const preparedBatch = batchCards.map((card) => ({
    id: card.row.id,
    front: prepareCardTokens(card.frontTokens, frontStats),
    back: prepareCardTokens(card.backTokens, backStats),
  }));
  const preparedLibrary = libraryCards.map((card) => ({
    row: card.row,
    front: prepareCardTokens(card.frontTokens, frontStats),
    back: prepareCardTokens(card.backTokens, backStats),
  }));

  const bestByCandidateId = new Map<string, { row: T; score: number }>();

  for (const batchCard of preparedBatch) {
    const matches: Array<{ row: T; score: number }> = [];

    for (const candidate of preparedLibrary) {
      if (candidate.row.id === batchCard.id) continue;
      const frontScore = scorePreparedSimilarity(
        batchCard.front,
        candidate.front,
      );
      const backScore = scorePreparedSimilarity(batchCard.back, candidate.back);
      const score = combineTriageFaceScores(frontScore, backScore);
      if (score >= minScore) {
        matches.push({ row: candidate.row, score });
      }
    }

    matches.sort((a, b) => b.score - a.score);
    for (const match of matches.slice(0, perCardLimit)) {
      const existing = bestByCandidateId.get(match.row.id);
      if (!existing || match.score > existing.score) {
        bestByCandidateId.set(match.row.id, match);
      }
    }
  }

  return Array.from(bestByCandidateId.values())
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.row);
}
