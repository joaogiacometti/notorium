import {
  and,
  asc,
  eq,
  inArray,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import {
  selectTriageDuplicateCandidates,
  type TokenizedTriageCard,
  tokenizeTriageCards,
} from "@/features/flashcard-triage/candidates";
import type { TriageCard } from "@/features/flashcard-triage/contract";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import {
  type CorpusTokenStats,
  collectLookupTokens,
  selectInformativeTokens,
} from "@/features/flashcards/similarity";
import {
  buildAnyCandidateTokenMatchSql,
  buildCandidateMatchCountSql,
  readActiveFlashcardCount,
  readUserTokenStats,
} from "@/features/flashcards/similarity-sql";
import { flashcardLapseCount } from "@/features/flashcards/struggling-filter";
import { getFolderPathMapForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";

// Bounds for DB pre-filtering before IDF re-ranking across front + back faces.
const MAX_BATCH_DF_LOOKUP_TOKENS = 200;
const MAX_CANDIDATE_DF_ENRICH_TOKENS = 160;
const FRONT_RETRIEVAL_TOKENS_PER_CARD = 4;
const BACK_RETRIEVAL_TOKENS_PER_CARD = 3;
const RAW_CANDIDATES_PER_BATCH_CARD = 12;
const CANDIDATE_QUERY_CHUNK_SIZE = 10;

export interface FlashcardTriageBatch {
  /** Cards this run judges. */
  cards: TriageCard[];
  /** Similar active cards elsewhere in the library, offered as duplicates. */
  candidates: TriageCard[];
}

/**
 * The user's active cards among `cardIds`, plus similar cards from the whole
 * library as duplicate candidates. Ids that are not the user's, archived, or
 * gone are skipped.
 *
 * @example
 * const batch = await getFlashcardTriageBatchForUser(userId, pageIds);
 */
export async function getFlashcardTriageBatchForUser(
  userId: string,
  cardIds: string[],
): Promise<FlashcardTriageBatch> {
  const batchRows = await activeTriageRows(userId, cardIds)
    .orderBy(asc(flashcard.createdAt), asc(flashcard.id))
    .limit(LIMITS.flashcardTriageBatchMax);

  const [candidateRows, folderPaths] = await Promise.all([
    getDuplicateCandidates(userId, batchRows),
    getFolderPathMapForUser(userId),
  ]);
  const toCard = triageCardFrom(folderPaths);

  return {
    cards: batchRows.map(toCard),
    candidates: candidateRows.map(toCard),
  };
}

/**
 * The user's active cards among `cardIds`, in that order, for drafting the
 * cards that fix a suggestion. Ids that are not the user's, archived, or gone
 * are skipped.
 *
 * @example
 * const cards = await getTriageCardsForUser(userId, [keepId, ...duplicateIds]);
 */
export async function getTriageCardsForUser(
  userId: string,
  cardIds: string[],
): Promise<TriageCard[]> {
  const [rows, folderPaths] = await Promise.all([
    activeTriageRows(userId, cardIds),
    getFolderPathMapForUser(userId),
  ]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const toCard = triageCardFrom(folderPaths);
  return cardIds.flatMap((id) => {
    const row = byId.get(id);
    return row ? [toCard(row)] : [];
  });
}

// The user's active cards among `cardIds`, as triage reads them.
function activeTriageRows(userId: string, cardIds: string[]) {
  return getDb()
    .select(triageColumns)
    .from(flashcard)
    .where(
      and(
        eq(flashcard.userId, userId),
        inArray(flashcard.id, cardIds),
        triageableFilter(),
      ),
    );
}

function triageCardFrom(folderPaths: Map<string, string>) {
  return (row: TriageRow): TriageCard => ({
    id: row.id,
    frontText: row.frontText,
    backText: row.backText,
    folderId: row.folderId,
    folderPath: folderPaths.get(row.folderId) ?? "",
    lapseCount: row.lapseCount,
    speakFront: row.speakFront,
    updatedAt: row.updatedAt.toISOString(),
  });
}

const triageColumns = {
  id: flashcard.id,
  frontText: flashcard.frontText,
  backText: flashcard.backText,
  folderId: flashcard.folderId,
  lapseCount: flashcardLapseCount(),
  speakFront: flashcard.speakFront,
  updatedAt: flashcard.updatedAt,
};

type TriageRow = Pick<
  typeof flashcard.$inferSelect,
  "id" | "frontText" | "backText" | "folderId" | "speakFront" | "updatedAt"
> & { lapseCount: number };

/**
 * Cards triage may judge or merge: active, and with one front, back, and
 * schedule, which a cloze or a picture does not have.
 *
 * @example db.select().from(flashcard).where(triageableFilter());
 */
export function triageableFilter(): SQL {
  return and(activeFlashcardFilter(), eq(flashcard.type, "basic")) as SQL;
}

// Deck-IDF similarity narrows the library to genuine look-alikes per batch card
// across both front and back faces, preventing repeated question frames ("O que
// é...", "What is...") from crowding out real duplicates before the LLM judges.
async function getDuplicateCandidates(
  userId: string,
  batchRows: TriageRow[],
): Promise<TriageRow[]> {
  if (batchRows.length === 0) return [];

  const totalCards = await readActiveFlashcardCount(userId);
  if (totalCards <= batchRows.length) return [];

  const tokenizedBatch = tokenizeTriageCards(batchRows);
  const frontLookup = collectLookupTokens(
    tokenizedBatch.map((card) => card.frontTokens),
    MAX_BATCH_DF_LOOKUP_TOKENS,
  );
  const backLookup = collectLookupTokens(
    tokenizedBatch.map((card) => card.backTokens),
    MAX_BATCH_DF_LOOKUP_TOKENS,
  );

  const baseStats: CorpusTokenStats = {
    totalCards,
    documentFrequencies: new Map(),
  };
  const [initialFrontStats, initialBackStats] = await Promise.all([
    readUserTokenStats(userId, flashcard.frontText, frontLookup, baseStats),
    readUserTokenStats(userId, flashcard.backText, backLookup, baseStats),
  ]);

  const batchIds = batchRows.map((row) => row.id);
  const rawCandidateIds = await readRawCandidateIds(
    userId,
    batchIds,
    tokenizedBatch,
    initialFrontStats,
    initialBackStats,
  );
  if (rawCandidateIds.length === 0) return [];

  const rawCandidates = await getDb()
    .select(triageColumns)
    .from(flashcard)
    .where(
      and(
        eq(flashcard.userId, userId),
        triageableFilter(),
        notInArray(flashcard.id, batchIds),
        inArray(flashcard.id, rawCandidateIds),
      ),
    );
  if (rawCandidates.length === 0) return [];

  const tokenizedCandidates = tokenizeTriageCards(rawCandidates);
  const unseenFront = collectLookupTokens(
    tokenizedCandidates.map((card) => card.frontTokens),
    MAX_CANDIDATE_DF_ENRICH_TOKENS,
    initialFrontStats.documentFrequencies,
  );
  const unseenBack = collectLookupTokens(
    tokenizedCandidates.map((card) => card.backTokens),
    MAX_CANDIDATE_DF_ENRICH_TOKENS,
    initialBackStats.documentFrequencies,
  );

  const [frontStats, backStats] = await Promise.all([
    unseenFront.length > 0
      ? readUserTokenStats(
          userId,
          flashcard.frontText,
          unseenFront,
          initialFrontStats,
        )
      : Promise.resolve(initialFrontStats),
    unseenBack.length > 0
      ? readUserTokenStats(
          userId,
          flashcard.backText,
          unseenBack,
          initialBackStats,
        )
      : Promise.resolve(initialBackStats),
  ]);

  return selectTriageDuplicateCandidates(
    tokenizedBatch,
    tokenizedCandidates,
    frontStats,
    backStats,
  );
}

async function readRawCandidateIds(
  userId: string,
  batchIds: string[],
  tokenizedBatch: readonly TokenizedTriageCard<TriageRow>[],
  frontStats: CorpusTokenStats,
  backStats: CorpusTokenStats,
): Promise<string[]> {
  const branches: SQL[] = [];

  for (const card of tokenizedBatch) {
    const frontTokens = selectInformativeTokens(
      card.frontTokens,
      frontStats,
      FRONT_RETRIEVAL_TOKENS_PER_CARD,
    );
    const backTokens = selectInformativeTokens(
      card.backTokens,
      backStats,
      BACK_RETRIEVAL_TOKENS_PER_CARD,
    );
    const frontFilter = buildAnyCandidateTokenMatchSql(
      flashcard.frontText,
      frontTokens,
    );
    const backFilter = buildAnyCandidateTokenMatchSql(
      flashcard.backText,
      backTokens,
    );
    const combinedFilter =
      frontFilter && backFilter
        ? or(frontFilter, backFilter)
        : (frontFilter ?? backFilter);
    if (!combinedFilter) continue;

    const frontMatches = buildCandidateMatchCountSql(
      flashcard.frontText,
      frontTokens,
    );
    const backMatches = buildCandidateMatchCountSql(
      flashcard.backText,
      backTokens,
    );

    branches.push(sql`
      (
        SELECT ${flashcard.id} AS id
        FROM ${flashcard}
        WHERE ${flashcard.userId} = ${userId}
          AND ${triageableFilter()}
          AND ${notInArray(flashcard.id, batchIds)}
          AND (${combinedFilter})
        ORDER BY (${frontMatches} * 2 + ${backMatches}) DESC
        LIMIT ${RAW_CANDIDATES_PER_BATCH_CARD}
      )
    `);
  }

  if (branches.length === 0) return [];

  const chunks: SQL[][] = [];
  for (let i = 0; i < branches.length; i += CANDIDATE_QUERY_CHUNK_SIZE) {
    chunks.push(branches.slice(i, i + CANDIDATE_QUERY_CHUNK_SIZE));
  }

  const results = await Promise.all(
    chunks.map((chunk) =>
      getDb().execute<{ id: string }>(sql.join(chunk, sql` UNION `)),
    ),
  );

  const ids = new Set<string>();
  for (const result of results) {
    for (const row of result.rows) {
      ids.add(row.id);
    }
  }
  return Array.from(ids);
}
