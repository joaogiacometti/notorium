import { z } from "zod";

/** What a card asks: its front, its cloze blanks, or a picture's hidden areas. */
export const flashcardTypeSchema = z.enum([
  "basic",
  "cloze",
  "image_occlusion",
]);

export type FlashcardType = z.infer<typeof flashcardTypeSchema>;

export type FlashcardSide = "front" | "back";

/**
 * The text a card of each type has. A cloze answers in its own sentence and a
 * picture in itself, so neither has a back; the unused sides stay empty.
 */
export const FLASHCARD_SIDES: Record<FlashcardType, readonly FlashcardSide[]> =
  {
    basic: ["front", "back"],
    cloze: ["front"],
    image_occlusion: [],
  };
