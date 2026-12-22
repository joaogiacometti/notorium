import { and, desc, eq, or } from "drizzle-orm";
import { getDb } from "@/db/index";
import { conceptMap, file, flashcard, folder, note, quiz } from "@/db/schema";
import { getAllFoldersWithPathsForUser } from "@/features/folders/queries";
import { foldedContains } from "@/features/search/match-sql";
import type { SearchData } from "@/features/search/types";
import { LIMITS } from "@/lib/config/limits";
import { buildContainsSearchPattern } from "@/lib/search/pattern";

export async function getSearchDataForUser(
  userId: string,
  searchQuery: string,
): Promise<SearchData> {
  const searchPattern = buildContainsSearchPattern(searchQuery);
  const folderPathMap = await getAllFoldersWithPathsForUser(userId).then(
    (folders) =>
      new Map(
        folders.map((currentFolder) => [currentFolder.id, currentFolder.path]),
      ),
  );

  const [allNotes, allFiles, allQuizzes, allConceptMaps, allFlashcards] =
    await Promise.all([
      getDb()
        .select({
          id: note.id,
          title: note.title,
          content: note.content,
          folderId: note.folderId,
          folderName: folder.name,
        })
        .from(note)
        .innerJoin(folder, eq(note.folderId, folder.id))
        .where(
          and(
            eq(note.userId, userId),
            eq(folder.userId, userId),
            or(
              foldedContains(note.title, searchPattern),
              foldedContains(note.contentText, searchPattern),
              foldedContains(folder.name, searchPattern),
            ),
          ),
        )
        .orderBy(desc(note.updatedAt))
        .limit(LIMITS.searchResultsLimit),
      getDb()
        .select({
          id: file.id,
          title: file.title,
          folderId: file.folderId,
          type: file.type,
          folderName: folder.name,
        })
        .from(file)
        .innerJoin(folder, eq(file.folderId, folder.id))
        .where(
          and(
            eq(file.userId, userId),
            eq(folder.userId, userId),
            or(
              foldedContains(file.title, searchPattern),
              foldedContains(folder.name, searchPattern),
            ),
          ),
        )
        .orderBy(desc(file.updatedAt))
        .limit(LIMITS.searchResultsLimit),
      // Titles only: questions derive from notes, which are searchable, and
      // indexing them would surface answer keys.
      getDb()
        .select({
          id: quiz.id,
          title: quiz.title,
          folderId: quiz.folderId,
          folderName: folder.name,
        })
        .from(quiz)
        .innerJoin(folder, eq(quiz.folderId, folder.id))
        .where(
          and(
            eq(quiz.userId, userId),
            eq(folder.userId, userId),
            or(
              foldedContains(quiz.title, searchPattern),
              foldedContains(folder.name, searchPattern),
            ),
          ),
        )
        .orderBy(desc(quiz.updatedAt))
        .limit(LIMITS.searchResultsLimit),
      getDb()
        .select({
          id: conceptMap.id,
          title: conceptMap.title,
          folderId: conceptMap.folderId,
          folderName: folder.name,
        })
        .from(conceptMap)
        .innerJoin(folder, eq(conceptMap.folderId, folder.id))
        .where(
          and(
            eq(conceptMap.userId, userId),
            eq(folder.userId, userId),
            or(
              foldedContains(conceptMap.title, searchPattern),
              foldedContains(conceptMap.contentText, searchPattern),
              foldedContains(folder.name, searchPattern),
            ),
          ),
        )
        .orderBy(desc(conceptMap.updatedAt))
        .limit(LIMITS.searchResultsLimit),
      getDb()
        .select({
          id: flashcard.id,
          front: flashcard.front,
          back: flashcard.back,
          folderId: flashcard.folderId,
          folderName: folder.name,
        })
        .from(flashcard)
        .innerJoin(folder, eq(flashcard.folderId, folder.id))
        .where(
          and(
            eq(flashcard.userId, userId),
            or(
              foldedContains(flashcard.frontText, searchPattern),
              foldedContains(flashcard.backText, searchPattern),
            ),
          ),
        )
        .orderBy(desc(flashcard.updatedAt))
        .limit(LIMITS.searchResultsLimit),
    ]);

  return {
    notes: allNotes,
    files: allFiles,
    quizzes: allQuizzes,
    conceptMaps: allConceptMaps,
    flashcards: allFlashcards.map((flashcard) => ({
      ...flashcard,
      folderPath:
        (flashcard.folderId
          ? folderPathMap.get(flashcard.folderId)
          : undefined) ?? flashcard.folderName,
    })),
  };
}
