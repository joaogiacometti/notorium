import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import {
  collectLookupTokens,
  hasSubstantiveFrontForSimilarity,
  rankSimilarCandidates,
  selectInformativeTokens,
  selectTokensForDfLookup,
  tokenizeForSimilarity,
} from "@/features/flashcards/similarity";
import {
  buildAnyCandidateTokenMatchSql,
  buildCandidateMatchCountSql,
  readUserTokenStats,
} from "@/features/flashcards/similarity-sql";
import type { SimilarFlashcard } from "@/features/flashcards/types";
import { getFolderPathForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";
import { uniqueItems } from "@/lib/utils";

// How many rarest query tokens anchor the Postgres candidate lookup.
const MAX_RETRIEVAL_TOKENS = 5;
// Cap candidate-only tokens whose DF we enrich before final re-ranking.
const MAX_CANDIDATE_DF_ENRICH_TOKENS = 48;

/**
 * The user's active cards whose front is close to `frontText`, closest first,
 * so a new card can point at what already exists.
 *
 * Uses deck-aware IDF weighting over accent-folded tokens (backed by the
 * fronts' trigram index) so repeated question frames in any language ("O que
 * é...", "What is...", custom templates) lose weight automatically instead of
 * flagging unrelated cards.
 *
 * @example
 * const similar = await getSimilarFlashcardsForUser(userId, "What does DNS resolve?");
 */
export async function getSimilarFlashcardsForUser(
  userId: string,
  frontText: string,
): Promise<SimilarFlashcard[]> {
  if (!hasSubstantiveFrontForSimilarity(frontText)) return [];

  const queryTokens = tokenizeForSimilarity(frontText);
  const queryLookupTokens = selectTokensForDfLookup(queryTokens);
  if (queryLookupTokens.length === 0) return [];

  const initialStats = await readUserTokenStats(
    userId,
    flashcard.frontText,
    queryLookupTokens,
  );
  if (initialStats.totalCards === 0) return [];

  const retrievalTokens = selectInformativeTokens(
    queryTokens,
    initialStats,
    MAX_RETRIEVAL_TOKENS,
  );
  if (retrievalTokens.length === 0) return [];

  const candidateFilter = buildAnyCandidateTokenMatchSql(
    flashcard.frontText,
    retrievalTokens,
  );
  if (!candidateFilter) return [];

  const matchCount = buildCandidateMatchCountSql(
    flashcard.frontText,
    retrievalTokens,
  );
  const trigramTieBreaker = sql<number>`similarity(immutable_unaccent(${flashcard.frontText}), immutable_unaccent(${frontText}))`;

  const candidateRows = await getDb()
    .select({
      id: flashcard.id,
      frontText: flashcard.frontText,
      folderId: flashcard.folderId,
    })
    .from(flashcard)
    .where(
      and(
        eq(flashcard.userId, userId),
        activeFlashcardFilter(),
        candidateFilter,
      ),
    )
    .orderBy(desc(matchCount), desc(trigramTieBreaker))
    .limit(LIMITS.similarFlashcardCandidatePoolMax);

  if (candidateRows.length === 0) return [];

  const tokenizedCandidates = candidateRows.map((row) => ({
    row,
    tokens: tokenizeForSimilarity(row.frontText),
  }));

  const unseenCandidateTokens = collectLookupTokens(
    tokenizedCandidates.map((entry) => entry.tokens),
    MAX_CANDIDATE_DF_ENRICH_TOKENS,
    initialStats.documentFrequencies,
  );

  const stats =
    unseenCandidateTokens.length > 0
      ? await readUserTokenStats(
          userId,
          flashcard.frontText,
          unseenCandidateTokens,
          initialStats,
        )
      : initialStats;

  const ranked = rankSimilarCandidates(
    queryTokens,
    tokenizedCandidates,
    (entry) => entry.tokens,
    stats,
    {
      minScore: LIMITS.similarFlashcardMinScore,
      limit: LIMITS.similarFlashcardsMax,
    },
  );

  // Most keystrokes match nothing; paths are read only for the few matches.
  if (ranked.length === 0) return [];

  const folderIds = uniqueItems(ranked.map(({ item }) => item.row.folderId));
  const paths = new Map(
    await Promise.all(
      folderIds.map(
        async (id) => [id, await getFolderPathForUser(userId, id)] as const,
      ),
    ),
  );

  return ranked.map(({ item: { row } }) => ({
    id: row.id,
    frontText: row.frontText,
    folderPath: paths.get(row.folderId) ?? "",
  }));
}
