import type { InferSelectModel } from "drizzle-orm";
import type { folder } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type FolderEntity = InferSelectModel<typeof folder>;
export type FolderAncestor = Pick<FolderEntity, "id" | "name">;
/** What deleting a folder removes; descendant counts exclude the folder itself. */
export interface FolderDeletionSummary {
  nestedFolderCount: number;
  noteCount: number;
  pdfCount: number;
  flashcardCount: number;
}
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
export type FolderEditDto = Pick<FolderEntity, "id" | "name">;

export type MoveFolderResult = ActionResult<{
  id: string;
  previousParentFolderId: string | null;
  newParentFolderId: string | null;
}>;
