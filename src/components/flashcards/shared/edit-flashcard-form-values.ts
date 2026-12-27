import type { FlashcardEntity } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";

/**
 * Maps a stored flashcard into the edit form's default values.
 *
 * @example
 * getEditFlashcardFormValues(flashcard) // { id, folderId, type, front, back, … }
 */
export function getEditFlashcardFormValues(
  flashcard: Pick<
    FlashcardEntity,
    "id" | "folderId" | "type" | "front" | "back" | "occlusion" | "speakFront"
  >,
): FlashcardFormValues {
  return {
    id: flashcard.id,
    folderId: flashcard.folderId ?? "",
    type: flashcard.type,
    front: flashcard.front,
    back: flashcard.back,
    occlusion: flashcard.occlusion,
    speakFront: flashcard.speakFront,
  };
}
