import type { InferSelectModel } from "drizzle-orm";
import type { file } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type FileEntity = InferSelectModel<typeof file>;

/** Format of an uploaded file; each type has its own reader. */
export type FileType = FileEntity["type"];

export type FileListItem = Pick<
  FileEntity,
  "id" | "title" | "updatedAt" | "folderId" | "type"
>;

/** Token and server-chosen pathname for one direct browser-to-storage upload. */
export type PrepareFileUploadResult = ActionResult<{
  pathname: string;
  clientToken: string;
}>;

export type CreateFileResult = ActionResult<{
  folderId: string;
  fileId: string;
}>;

export type FileMutationResult = ActionResult<{ folderId: string }>;
