import type { InferSelectModel } from "drizzle-orm";
import type { pdfDocument } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type PdfDocumentEntity = InferSelectModel<typeof pdfDocument>;

export type PdfListItem = Pick<
  PdfDocumentEntity,
  "id" | "title" | "updatedAt" | "folderId"
>;

/** Token and server-chosen pathname for one direct browser-to-storage upload. */
export type PreparePdfUploadResult = ActionResult<{
  pathname: string;
  clientToken: string;
}>;

export type CreatePdfResult = ActionResult<{ folderId: string; pdfId: string }>;

export type PdfMutationResult = ActionResult<{ folderId: string }>;
