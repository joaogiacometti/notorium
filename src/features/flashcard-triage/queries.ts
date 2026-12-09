import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import type { TriageCard } from "@/features/flashcard-triage/contract";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import { getFolderPathMapForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";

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
  const batchRows = await getDb()
    .select(triageColumns)
    .from(flashcard)
    .where(
      and(
        eq(flashcard.userId, userId),
        inArray(flashcard.id, cardIds),
        activeFlashcardFilter(),
      ),
    )
    .orderBy(asc(flashcard.createdAt), asc(flashcard.id))
    .limit(LIMITS.flashcardTriageBatchMax);

  const [candidateRows, folderPaths] = await Promise.all([
    getDuplicateCandidates(
      userId,
      batchRows.map((row) => row.id),
    ),
    getFolderPathMapForUser(userId),
  ]);
  const toCard = (row: TriageRow): TriageCard => ({
    id: row.id,
    frontText: row.frontText,
    backText: row.backText,
    folderId: row.folderId,
    folderPath: folderPaths.get(row.folderId) ?? "",
    lapseCount: row.lapseCount,
    speakFront: row.speakFront,
  });

  return {
    cards: batchRows.map(toCard),
    candidates: candidateRows.map(toCard),
  };
}

const triageColumns = {
  id: flashcard.id,
  frontText: flashcard.frontText,
  backText: flashcard.backText,
  folderId: flashcard.folderId,
  lapseCount: flashcard.lapseCount,
  speakFront: flashcard.speakFront,
};

type TriageRow = {
  [Key in keyof typeof triageColumns]: (typeof flashcard.$inferSelect)[Key];
};

// Cheap text similarity narrows the library to a few look-alikes per card,
// using the fronts' accent-folded trigram index; the model then decides which
// actually test the same thing.
async function getDuplicateCandidates(
  userId: string,
  batchIds: string[],
): Promise<TriageRow[]> {
  if (batchIds.length === 0) {
    return [];
  }

  const result = await getDb().execute<{
    id: string;
    front_text: string;
    back_text: string;
    folder_id: string;
    lapse_count: number;
    speak_front: boolean;
  }>(sql`
    SELECT DISTINCT c.id, c.front_text, c.back_text, c.folder_id, c.lapse_count,
      c.speak_front
    FROM ${flashcard} b
    CROSS JOIN LATERAL (
      SELECT o.id, o.front_text, o.back_text, o.folder_id, o.lapse_count,
        o.speak_front
      FROM ${flashcard} o
      WHERE o.user_id = ${userId}
        AND o.archived_at IS NULL
        AND o.id <> b.id
        AND immutable_unaccent(o.front_text) % immutable_unaccent(b.front_text)
      ORDER BY similarity(
        immutable_unaccent(o.front_text),
        immutable_unaccent(b.front_text)
      ) DESC
      LIMIT ${LIMITS.flashcardTriageCandidatesPerCard}
    ) c
    WHERE b.user_id = ${userId}
      AND b.id IN (${sql.join(
        batchIds.map((id) => sql`${id}`),
        sql`, `,
      )})
  `);

  const inBatch = new Set(batchIds);
  return result.rows
    .filter((row) => !inBatch.has(row.id))
    .map((row) => ({
      id: row.id,
      frontText: row.front_text,
      backText: row.back_text,
      folderId: row.folder_id,
      lapseCount: Number(row.lapse_count),
      speakFront: row.speak_front,
    }));
}
