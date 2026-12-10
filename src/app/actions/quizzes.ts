"use server";

import {
  deleteQuizForUser,
  removeQuizQuestionForUser,
  renameQuizForUser,
} from "@/features/quizzes/mutations";
import type { QuizMutationResult } from "@/features/quizzes/types";
import {
  type DeleteQuizForm,
  deleteQuizSchema,
  type RemoveQuizQuestionForm,
  type RenameQuizForm,
  removeQuizQuestionSchema,
  renameQuizSchema,
} from "@/features/quizzes/validation";
import { runValidatedUserAction } from "@/lib/server/action-runner";
import {
  revalidateAppShell,
  revalidateDocumentPage,
} from "@/lib/server/revalidate-views";

export async function renameQuiz(
  data: RenameQuizForm,
): Promise<QuizMutationResult> {
  const result = await runValidatedUserAction(
    "quizzes.renameQuiz",
    renameQuizSchema,
    data,
    "quizzes.invalidData",
    (userId, parsedData) => renameQuizForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

export async function deleteQuiz(
  data: DeleteQuizForm,
): Promise<QuizMutationResult> {
  const result = await runValidatedUserAction(
    "quizzes.deleteQuiz",
    deleteQuizSchema,
    data,
    "quizzes.invalidData",
    (userId, parsedData) => deleteQuizForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateAppShell();
  }

  return result;
}

/** Removes one question; only the quiz's own page shows its questions. */
export async function removeQuizQuestion(
  data: RemoveQuizQuestionForm,
): Promise<QuizMutationResult> {
  const result = await runValidatedUserAction(
    "quizzes.removeQuizQuestion",
    removeQuizQuestionSchema,
    data,
    "quizzes.invalidData",
    (userId, parsedData) => removeQuizQuestionForUser(userId, parsedData),
  );

  if (result.success) {
    revalidateDocumentPage("quiz", result.folderId, data.id);
  }

  return result;
}
