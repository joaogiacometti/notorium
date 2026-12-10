import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/index";
import { quiz } from "@/db/schema";
import {
  checkDocumentFolderCapacity,
  moveDocumentForUser,
} from "@/features/documents/move-target";
import { getDocumentFolderIdForUser } from "@/features/documents/queries";
import type {
  MoveDocumentMutationInput,
  MoveDocumentResult,
} from "@/features/documents/types";
import type { QuizQuestion } from "@/features/quizzes/contract";
import type {
  GenerateQuizResult,
  QuizMutationResult,
} from "@/features/quizzes/types";
import type {
  DeleteQuizForm,
  RemoveQuizQuestionForm,
  RenameQuizForm,
} from "@/features/quizzes/validation";
import { actionError } from "@/lib/server/server-action-errors";

function ownedQuizFilter(userId: string, quizId: string) {
  return and(eq(quiz.id, quizId), eq(quiz.userId, userId));
}

/**
 * Saves a generated quiz in one of the user's folders. Quizzes have no
 * per-folder limit; generation itself is rate limited.
 *
 * @example
 * await createQuizForUser(userId, { folderId, title, questions });
 */
export async function createQuizForUser(
  userId: string,
  data: { folderId: string; title: string; questions: QuizQuestion[] },
): Promise<GenerateQuizResult> {
  const folderError = await checkDocumentFolderCapacity(userId, data.folderId);
  if (folderError) {
    return folderError;
  }

  const [created] = await getDb()
    .insert(quiz)
    .values({ ...data, userId })
    .returning({ id: quiz.id });
  if (!created) {
    return actionError("common.generic");
  }

  return { success: true, quizId: created.id, folderId: data.folderId };
}

export async function renameQuizForUser(
  userId: string,
  data: RenameQuizForm,
): Promise<QuizMutationResult> {
  const saved = await getDb()
    .update(quiz)
    .set({ title: data.title })
    .where(ownedQuizFilter(userId, data.id))
    .returning({ folderId: quiz.folderId });

  const row = saved[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("quizzes.notFound");
}

export async function deleteQuizForUser(
  userId: string,
  data: DeleteQuizForm,
): Promise<QuizMutationResult> {
  const deleted = await getDb()
    .delete(quiz)
    .where(ownedQuizFilter(userId, data.id))
    .returning({ folderId: quiz.folderId });

  const row = deleted[0];
  return row
    ? { success: true, folderId: row.folderId }
    : actionError("quizzes.notFound");
}

/** Reparents a quiz to another folder (tree drag-and-drop). */
export function moveQuizForUser(
  userId: string,
  data: MoveDocumentMutationInput,
): Promise<MoveDocumentResult> {
  return moveDocumentForUser(userId, data, {
    findFolderId: (ownerId, id) =>
      getDocumentFolderIdForUser(ownerId, { kind: "quiz", id }),
    notFoundCode: "quizzes.notFound",
    reparent: async (ownerId, id, folderId) => {
      await getDb()
        .update(quiz)
        .set({ folderId })
        .where(ownedQuizFilter(ownerId, id));
    },
  });
}

/**
 * Removes one question, such as one with a wrong answer key. The last
 * question stays: an empty quiz is deleted instead.
 *
 * @example
 * await removeQuizQuestionForUser(userId, { id: quizId, questionId });
 */
export async function removeQuizQuestionForUser(
  userId: string,
  data: RemoveQuizQuestionForm,
): Promise<QuizMutationResult> {
  // Locks the row so two removals at once cannot write back each other's
  // question.
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ questions: quiz.questions, folderId: quiz.folderId })
      .from(quiz)
      .where(ownedQuizFilter(userId, data.id))
      .for("update");
    if (!existing) {
      return actionError("quizzes.notFound");
    }

    const questions = existing.questions.filter(
      (question) => question.id !== data.questionId,
    );
    if (questions.length === existing.questions.length) {
      return actionError("quizzes.questionNotFound");
    }
    if (questions.length === 0) {
      return actionError("quizzes.lastQuestion");
    }

    await tx
      .update(quiz)
      .set({ questions })
      .where(ownedQuizFilter(userId, data.id));
    return { success: true, folderId: existing.folderId };
  });
}
