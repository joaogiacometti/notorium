export enum ShortcutCategory {
  Global = "global",
  StudyAssistant = "study_assistant",
  NotesEditor = "notes_editor",
  FlashcardEditor = "flashcard_editor",
  FlashcardReview = "flashcard_review",
  BookReader = "book_reader",
  Quiz = "quiz",
  ConceptMap = "concept_map",
}

/**
 * "keys" entries are key chords formatted per platform (cmd → ⌘);
 * "typed" entries are literal text the user types or a gesture, rendered verbatim.
 */
export type ShortcutKind = "keys" | "typed";

export interface Shortcut {
  id: string;
  kind: ShortcutKind;
  keys: string[];
  description: string;
  category: ShortcutCategory;
  /**
   * Universal OS-level shortcuts (e.g. plain copy) that every user already
   * knows. Kept in the registry for completeness but hidden from the help
   * dialog so it stays focused on app-specific shortcuts.
   */
  universal?: boolean;
}
