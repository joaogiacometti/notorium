import type { InferSelectModel } from "drizzle-orm";
import type { flashcard } from "@/db/schema";
import type { FlashcardSourceLink } from "@/features/flashcards/source-contract";
import type { RichTextDocument } from "@/lib/editor/document";
import type {
  ActionErrorResult,
  ActionResult,
} from "@/lib/server/server-action-errors";

export type FlashcardEntity = Omit<
  InferSelectModel<typeof flashcard>,
  "frontText" | "backText"
>;
/** A stored card plus its resolved source link. */
type FlashcardWithSourceEntity = FlashcardEntity & {
  source: FlashcardSourceLink | null;
};
export type FlashcardDetailEntity = FlashcardWithSourceEntity & {
  folderName: string;
  folderPath: string;
};
export type FlashcardManageItem = Pick<
  FlashcardEntity,
  "id" | "folderId" | "updatedAt" | "studyLaterAt" | "archivedAt" | "lapseCount"
> & {
  front: RichTextDocument;
  folderName: string;
  folderPath: string;
};
/** Minimal card metadata needed to select and act on matching flashcards across pages. */
export interface FlashcardSelectionItem {
  id: string;
  studyLater: boolean;
  archived: boolean;
}
/** A card's full content plus its folder, as copy reads it. */
export type FlashcardContentItem = Pick<
  FlashcardEntity,
  "id" | "front" | "back" | "folderId"
> & {
  folderName: string;
  folderPath: string;
};
/** When an active card last changed; a view built from it is stale once this moves. */
export type FlashcardVersion = Pick<FlashcardEntity, "id" | "updatedAt">;

/** An existing card whose front looks like one being written. */
export interface SimilarFlashcard {
  id: string;
  frontText: string;
  folderPath: string;
}
export interface FlashcardManagePage {
  items: FlashcardManageItem[];
  total: number;
  folderCardCount: number | null;
}

/** Cards a bulk write changed and the folders they were in. */
type BulkFlashcardsChange = { ids: string[]; folderIds: string[] };

export type CreateFlashcardResult = ActionResult<{
  flashcard: FlashcardEntity;
}>;
/**
 * A save of several cards that failed, so none were saved; `failedDrafts`
 * names the cards that could not be, by their position in the batch.
 */
export type FlashcardBatchFailure = ActionErrorResult & {
  failedDrafts?: Array<{ index: number; error: ActionErrorResult }>;
};
/** Several new cards saved in one write: all of them, or none. */
export type CreateFlashcardsResult =
  | { success: true; flashcards: FlashcardEntity[] }
  | FlashcardBatchFailure;
export type EditFlashcardResult = ActionResult<{
  flashcard: FlashcardEntity;
  previousFolderId: string | null;
}>;
export type DeleteFlashcardResult = ActionResult<{
  id: string;
  folderId: string | null;
}>;
export type ResetFlashcardResult = ActionResult<{ flashcard: FlashcardEntity }>;
export type BulkDeleteFlashcardsResult = ActionResult<BulkFlashcardsChange>;
export type BulkResetFlashcardsResult = ActionResult<BulkFlashcardsChange>;
export type BulkMoveFlashcardsResult = ActionResult<{
  ids: string[];
  folderId: string;
  previousFolderIds: string[];
}>;
export type SetFlashcardStudyLaterResult = ActionResult<{
  studyLaterAt: Date | null;
}>;
export type BulkSetFlashcardsStudyLaterResult = SetFlashcardStudyLaterResult;
export type SetFlashcardsArchivedResult = ActionResult<{
  archivedAt: Date | null;
}>;
