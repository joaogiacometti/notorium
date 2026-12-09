import { sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import type { SimilarFlashcard } from "@/features/flashcards/types";
import { getFolderPathForUser } from "@/features/folders/queries";
import { LIMITS } from "@/lib/config/limits";
import { uniqueItems } from "@/lib/utils";

/**
 * The user's active cards whose front is textually close to `frontText`,
 * closest first, so a new card can point at what already exists. Uses the
 * fronts' accent-folded trigram index; it does not judge meaning.
 *
 * @example
 * const similar = await getSimilarFlashcardsForUser(userId, "What does DNS resolve?");
 */
export async function getSimilarFlashcardsForUser(
  userId: string,
  frontText: string,
): Promise<SimilarFlashcard[]> {
  const score = sql`similarity(immutable_unaccent(${flashcard.frontText}), immutable_unaccent(${frontText}))`;
  const result = await getDb().execute<{
    id: string;
    front_text: string;
    folder_id: string;
  }>(sql`
    SELECT ${flashcard.id}, ${flashcard.frontText}, ${flashcard.folderId}
    FROM ${flashcard}
    WHERE ${flashcard.userId} = ${userId}
      AND ${activeFlashcardFilter()}
      AND immutable_unaccent(${flashcard.frontText}) % immutable_unaccent(${frontText})
      AND ${score} >= ${LIMITS.similarFlashcardMinScore}
    ORDER BY ${score} DESC
    LIMIT ${LIMITS.similarFlashcardsMax}
  `);
  // Most keystrokes match nothing; paths are read only for the few matches.
  if (result.rows.length === 0) return [];
  const folderIds = uniqueItems(result.rows.map((row) => row.folder_id));
  const paths = new Map(
    await Promise.all(
      folderIds.map(
        async (id) => [id, await getFolderPathForUser(userId, id)] as const,
      ),
    ),
  );

  return result.rows.map((row) => ({
    id: row.id,
    frontText: row.front_text,
    folderPath: paths.get(row.folder_id) ?? "",
  }));
}
