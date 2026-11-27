import type { DocumentKind } from "@/features/documents/types";

/**
 * Note a card was originally made from, resolved to its current title and
 * location. New cards no longer record one; existing links are still shown.
 */
export interface FlashcardSourceLink {
  kind: Extract<DocumentKind, "note">;
  id: string;
  title: string;
  folderId: string;
}
