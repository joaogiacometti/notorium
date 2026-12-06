import type { FlashcardEntity } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";

/**
 * Maps a stored flashcard into the edit form's default values.
 *
 * @example
 * getEditFlashcardFormValues(flashcard) // { id, folderId, front, back, speakFront }
 */
export function getEditFlashcardFormValues(
  flashcard: Pick<
    FlashcardEntity,
    "id" | "folderId" | "front" | "back" | "speakFront"
  >,
): FlashcardFormValues {
  return {
    id: flashcard.id,
    folderId: flashcard.folderId ?? "",
    front: flashcard.front,
    back: flashcard.back,
    speakFront: flashcard.speakFront,
  };
}
