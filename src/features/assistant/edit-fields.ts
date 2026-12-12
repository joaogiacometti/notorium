// Plain constants shared by the assistant's always-loaded client state and its
// edit contracts. The contracts parse Markdown with the editor schema, so they
// load on demand; these must not pull them in.

/** Raw size cap for a card side sent to the assistant; the visible-text limit
 * is checked separately, as saved cards count it. Markdown needs room for
 * tables and syntax. */
export const ASSISTANT_CARD_SIDE_MAX_CHARS = 100_000;

export const FLASHCARD_TEXT_FIELDS = ["front", "back"] as const;
export const FLASHCARD_EDIT_FIELDS = [
  ...FLASHCARD_TEXT_FIELDS,
  "folder",
] as const;
export type FlashcardTextField = (typeof FLASHCARD_TEXT_FIELDS)[number];
export type FlashcardEditField = (typeof FLASHCARD_EDIT_FIELDS)[number];
