import type { InferSelectModel } from "drizzle-orm";
import type { conceptMap } from "@/db/schema";
import type { ActionResult } from "@/lib/server/server-action-errors";

export type ConceptMapEntity = Omit<
  InferSelectModel<typeof conceptMap>,
  "contentText"
>;

/** The columns a concept map contributes to a document list. */
export type ConceptMapListItem = Pick<
  ConceptMapEntity,
  "id" | "title" | "updatedAt" | "folderId"
>;

export type CreateConceptMapResult = ActionResult<{
  folderId: string;
  conceptMapId: string;
}>;

export type ConceptMapMutationResult = ActionResult<{ folderId: string }>;
