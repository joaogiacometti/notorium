import type { InferSelectModel } from "drizzle-orm";
import type { quiz } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type QuizEntity = InferSelectModel<typeof quiz>;

export type QuizListItem = Pick<
  QuizEntity,
  "id" | "title" | "updatedAt" | "folderId"
>;

/** A note the quiz form offers as material, from the folder's subtree. */
export interface QuizSourceNote {
  id: string;
  title: string;
  /** `::`-joined path of the note's folder below the quiz's; "" for the folder itself. */
  subPath: string;
  /** Length of the note's text, the unit of the material limit. */
  chars: number;
}

/** A PDF or EPUB file the quiz form offers as material; the browser reads its text. */
export interface QuizSourceFile {
  id: string;
  title: string;
  /** `::`-joined path of the file's folder below the quiz's; "" for the folder itself. */
  subPath: string;
  /** Same-origin URL of the stored file. */
  url: string;
}

/** Everything in a folder's subtree a quiz can be generated from. */
export interface QuizSources {
  notes: QuizSourceNote[];
  pdfs: QuizSourceFile[];
  epubs?: QuizSourceFile[];
}

export type GenerateQuizResult = ActionResult<{
  quizId: string;
  folderId: string;
}>;

export type QuizMutationResult = ActionResult<{ folderId: string }>;
