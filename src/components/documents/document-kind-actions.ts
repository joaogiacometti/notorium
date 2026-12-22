import type { QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { deleteConceptMap, renameConceptMap } from "@/app/actions/concept-maps";
import { deleteFile, renameFile } from "@/app/actions/files";
import { deleteNote, editNote } from "@/app/actions/notes";
import { deleteQuiz, renameQuiz } from "@/app/actions/quizzes";
import { conceptMapTitleFormSchema } from "@/features/concept-maps/validation";
import type { DocumentKind } from "@/features/documents/types";
import { fileTitleFormSchema } from "@/features/files/validation";
import { noteTitleFormSchema } from "@/features/notes/title-validation";
import { quizTitleFormSchema } from "@/features/quizzes/validation";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import type { MutationResult } from "@/lib/server/server-action-errors";

type DocumentActionResult = Promise<MutationResult>;

interface DocumentKindActions {
  /** Singular name shown mid-sentence in dialogs, such as "Rename note". */
  label: string;
  titleSchema: z.ZodType<{ title: string }, { title: string }>;
  rename: (id: string, title: string) => DocumentActionResult;
  remove: (id: string) => DocumentActionResult;
}

export const DOCUMENT_KIND_ACTIONS = {
  note: {
    label: "note",
    titleSchema: noteTitleFormSchema,
    rename: (id, title) => editNote({ id, title }),
    remove: (id) => deleteNote({ id }),
  },
  file: {
    label: "file",
    titleSchema: fileTitleFormSchema,
    rename: (id, title) => renameFile({ id, title }),
    remove: (id) => deleteFile({ id }),
  },
  quiz: {
    label: "quiz",
    titleSchema: quizTitleFormSchema,
    rename: (id, title) => renameQuiz({ id, title }),
    remove: (id) => deleteQuiz({ id }),
  },
  map: {
    label: "concept map",
    titleSchema: conceptMapTitleFormSchema,
    rename: (id, title) => renameConceptMap({ id, title }),
    remove: (id) => deleteConceptMap({ id }),
  },
} satisfies Record<DocumentKind, DocumentKindActions>;

/**
 * Runs a rename or delete and, once it succeeds, refreshes the dependent
 * client views through the shared document invalidation policy.
 */
export async function runDocumentAction(
  queryClient: QueryClient,
  action: () => DocumentActionResult,
  folderId?: string,
): DocumentActionResult {
  const result = await action();
  if (result.success) {
    await invalidateDocumentViews(
      queryClient,
      folderId ? [folderId] : undefined,
    );
  }
  return result;
}
