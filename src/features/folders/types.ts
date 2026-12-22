import type { InferSelectModel } from "drizzle-orm";
import type { folder } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type FolderEntity = InferSelectModel<typeof folder>;
/** What deleting a folder removes; descendant counts exclude the folder itself. */
export type FolderDeletionSummary = {
  nestedFolderCount: number;
  noteCount: number;
  fileCount: number;
  quizCount: number;
  conceptMapCount: number;
  flashcardCount: number;
};
export interface FolderOption extends FolderEntity {
  path: string;
}
export interface FolderTreeNode extends FolderEntity {
  documentCount: number;
  // Cards due now in this folder and all descendants. Drives the sidebar
  // review indicator; 0 when nothing is due.
  dueFlashcardCount: number;
  children: FolderTreeNode[];
  path: string;
}
/** The app-shell sidebar's data: the folder tree and what a full review holds. */
export interface FolderTree {
  roots: FolderTreeNode[];
  /** Cards due now across every folder, new cards capped once. */
  dueFlashcardCount: number;
}
export type FolderEditDto = Pick<FolderEntity, "id" | "name">;

export type MoveFolderResult = ActionResult<{
  id: string;
  previousParentFolderId: string | null;
  newParentFolderId: string | null;
}>;
