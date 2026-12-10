import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { folder, note, quiz } from "@/db/schema";
import {
  getDescendantFolderIds,
  getFolderPathMapForUser,
} from "@/features/folders/queries";
import type {
  QuizEntity,
  QuizListItem,
  QuizSourceNote,
} from "@/features/quizzes/types";

export async function getQuizzesByFolderForUser(
  userId: string,
  folderId: string,
): Promise<QuizListItem[]> {
  return getDb()
    .select({
      id: quiz.id,
      title: quiz.title,
      updatedAt: quiz.updatedAt,
      folderId: quiz.folderId,
    })
    .from(quiz)
    .innerJoin(folder, eq(quiz.folderId, folder.id))
    .where(
      and(
        eq(quiz.folderId, folderId),
        eq(quiz.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .orderBy(desc(quiz.updatedAt));
}

export async function getQuizByIdForUser(
  userId: string,
  quizId: string,
): Promise<QuizEntity | null> {
  const results = await getDb()
    .select({ quiz })
    .from(quiz)
    .innerJoin(folder, eq(quiz.folderId, folder.id))
    .where(
      and(
        eq(quiz.id, quizId),
        eq(quiz.userId, userId),
        eq(folder.userId, userId),
      ),
    )
    .limit(1);

  return results[0]?.quiz ?? null;
}

/**
 * The notes a quiz in `folderId` can be generated from: the folder's and its
 * subfolders', each with its folder's path below this one, ordered by that
 * path then title. Reads text length, never content. Empty when the folder
 * is not the user's.
 *
 * @example
 * const notes = await getQuizSourceNotesForUser(userId, folderId);
 */
export async function getQuizSourceNotesForUser(
  userId: string,
  folderId: string,
): Promise<QuizSourceNote[]> {
  const folderIds = await getDescendantFolderIds(userId, folderId);
  if (folderIds.length === 0) return [];

  const [rows, paths] = await Promise.all([
    getDb()
      .select({
        id: note.id,
        title: note.title,
        folderId: note.folderId,
        chars: sql<number>`char_length(${note.contentText})`.mapWith(Number),
      })
      .from(note)
      .where(and(eq(note.userId, userId), inArray(note.folderId, folderIds)))
      .orderBy(note.title),
    getFolderPathMapForUser(userId),
  ]);

  const rootPrefix = `${paths.get(folderId) ?? ""}::`;
  return rows
    .map(({ folderId: noteFolderId, ...row }) => ({
      ...row,
      subPath:
        noteFolderId === folderId
          ? ""
          : (paths.get(noteFolderId) ?? "").slice(rootPrefix.length),
    }))
    .sort((left, right) => left.subPath.localeCompare(right.subPath));
}

/**
 * The selected notes a generation reads, limited to the user's notes in the
 * folder's subtree. Ids outside it are left out, so a caller compares counts.
 *
 * @example
 * const notes = await getQuizMaterialForUser(userId, folderId, noteIds);
 */
export async function getQuizMaterialForUser(
  userId: string,
  folderId: string,
  noteIds: readonly string[],
) {
  const folderIds = await getDescendantFolderIds(userId, folderId);
  if (folderIds.length === 0) return [];

  return getDb()
    .select({
      id: note.id,
      title: note.title,
      content: note.content,
      chars: sql<number>`char_length(${note.contentText})`.mapWith(Number),
      blank: sql<boolean>`btrim(${note.contentText}) = ''`,
    })
    .from(note)
    .where(
      and(
        eq(note.userId, userId),
        inArray(note.id, [...noteIds]),
        inArray(note.folderId, folderIds),
      ),
    )
    .orderBy(note.title);
}
