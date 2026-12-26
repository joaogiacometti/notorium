export enum ShortcutCategory {
  Global = "global",
  StudyAssistant = "study_assistant",
  NotesEditor = "notes_editor",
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

export interface ShortcutCategorySection {
  category: ShortcutCategory;
  label: string;
}

/** Display order and headings for the shortcuts help dialog. */
export const shortcutCategorySections: ShortcutCategorySection[] = [
  { category: ShortcutCategory.Global, label: "Global" },
  { category: ShortcutCategory.StudyAssistant, label: "Assistant" },
  { category: ShortcutCategory.NotesEditor, label: "Notes editor" },
  { category: ShortcutCategory.FlashcardReview, label: "Flashcard review" },
  { category: ShortcutCategory.BookReader, label: "EPUB and PDF reader" },
  { category: ShortcutCategory.Quiz, label: "Quiz" },
  { category: ShortcutCategory.ConceptMap, label: "Concept map" },
];

export const shortcutRegistry: Shortcut[] = [
  {
    id: "assistant-new-chat",
    kind: "typed",
    keys: ["/new"],
    description: "Stop the reply and clear the conversation",
    category: ShortcutCategory.StudyAssistant,
  },
  {
    id: "assistant-bypass",
    kind: "typed",
    keys: ["/bypass"],
    description: "Skip learning support until a new chat",
    category: ShortcutCategory.StudyAssistant,
  },
  {
    id: "assistant-command-select",
    kind: "keys",
    keys: ["enter"],
    description: "Run the highlighted composer command",
    category: ShortcutCategory.StudyAssistant,
  },
  {
    id: "assistant-command-navigate",
    kind: "keys",
    keys: ["arrowup", "arrowdown"],
    description: "Navigate composer commands",
    category: ShortcutCategory.StudyAssistant,
  },
  {
    id: "assistant-command-dismiss",
    kind: "keys",
    keys: ["escape"],
    description: "Dismiss composer menu, then minimize assistant",
    category: ShortcutCategory.StudyAssistant,
  },
  {
    id: "global-search",
    kind: "keys",
    keys: ["cmd+k", "ctrl+k"],
    description: "Search and run commands",
    category: ShortcutCategory.Global,
  },
  {
    id: "global-shortcuts-help",
    kind: "keys",
    keys: ["cmd+/", "ctrl+/"],
    description: "Show keyboard shortcuts",
    category: ShortcutCategory.Global,
  },
  {
    id: "global-toggle-sidebar",
    kind: "keys",
    keys: ["cmd+b", "ctrl+b"],
    description: "Toggle sidebar",
    category: ShortcutCategory.Global,
  },
  {
    id: "global-toggle-assistant",
    kind: "keys",
    keys: ["cmd+j", "ctrl+j"],
    description: "Toggle assistant",
    category: ShortcutCategory.Global,
  },
  {
    id: "editor-note-link",
    kind: "typed",
    keys: ["[["],
    description: "Link to another note",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-slash-table",
    kind: "typed",
    keys: ["/table"],
    description: "Insert a table",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-table-next-cell",
    kind: "keys",
    keys: ["tab"],
    description: "Move to the next table cell",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-slash-math",
    kind: "typed",
    keys: ["/math"],
    description: "Insert a block LaTeX equation",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-inline-math",
    kind: "typed",
    keys: ["$$...$$"],
    description: "Type inline LaTeX math",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-paste-block-math",
    kind: "typed",
    keys: ["$...$", "$$...$$"],
    description: "Paste inline ($...$) or block ($$...$$) LaTeX math",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-submit",
    kind: "keys",
    keys: ["cmd+enter", "ctrl+enter"],
    description: "Submit the editor form",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-link",
    kind: "keys",
    keys: ["cmd+k", "ctrl+k"],
    description: "Insert or edit a link",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-code-language",
    kind: "keys",
    keys: ["alt+enter"],
    description: "Change the language of a code block",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-focus-toolbar",
    kind: "keys",
    keys: ["alt+f10"],
    description: "Move to the formatting toolbar (arrow keys move within it)",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-zen-exit",
    kind: "keys",
    keys: ["escape"],
    description: "Exit zen mode",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "flashcard-reveal-grade",
    kind: "keys",
    keys: ["enter", "space"],
    description: "Reveal answer / grade Good after reveal",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-grade-again",
    kind: "keys",
    keys: ["1"],
    description: "Grade: Again",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-grade-hard",
    kind: "keys",
    keys: ["2"],
    description: "Grade: Hard",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-grade-good",
    kind: "keys",
    keys: ["3"],
    description: "Grade: Good",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-grade-easy",
    kind: "keys",
    keys: ["4"],
    description: "Grade: Easy",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-edit",
    kind: "keys",
    keys: ["alt+e"],
    description: "Edit flashcard",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-delete",
    kind: "keys",
    keys: ["alt+d"],
    description: "Delete flashcard",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-reset",
    kind: "keys",
    keys: ["alt+r"],
    description: "Reset review progress",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-undo",
    kind: "keys",
    keys: ["alt+u"],
    description: "Undo last review",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-study-later",
    kind: "keys",
    keys: ["alt+l"],
    description: "Toggle study later",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-archive",
    kind: "keys",
    keys: ["alt+a"],
    description: "Archive flashcard (review only)",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-speak-front",
    kind: "keys",
    keys: ["alt+s"],
    description: "Read the front aloud",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-toggle",
    kind: "keys",
    keys: ["alt+w"],
    description: "Open or close the scratchpad",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-select",
    kind: "keys",
    keys: ["v"],
    description: "Scratchpad: select, move, and delete ink",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-pen",
    kind: "keys",
    keys: ["p"],
    description: "Scratchpad: pen",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-eraser",
    kind: "keys",
    keys: ["e"],
    description: "Scratchpad: eraser",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-undo",
    kind: "keys",
    keys: ["cmd+z", "ctrl+z"],
    description: "Scratchpad: undo ink",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-redo",
    kind: "keys",
    keys: ["cmd+shift+z", "ctrl+shift+z"],
    description: "Scratchpad: redo ink",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-clear",
    kind: "keys",
    keys: ["alt+c"],
    description: "Scratchpad: clear ink",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-delete-selection",
    kind: "keys",
    keys: ["delete", "backspace"],
    description: "Scratchpad: delete the selected ink",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-scratchpad-deselect",
    kind: "keys",
    keys: ["escape"],
    description: "Scratchpad: deselect ink, then close scratchpad",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "flashcard-exit-session",
    kind: "keys",
    keys: ["escape"],
    description: "Close card editor, then exit review",
    category: ShortcutCategory.FlashcardReview,
  },
  {
    id: "epub-next-page",
    kind: "keys",
    keys: ["arrowright", "pagedown", "space"],
    description: "Next page (paged layout)",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "epub-previous-page",
    kind: "keys",
    keys: ["arrowleft", "pageup", "shift+space"],
    description: "Previous page (paged layout)",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "epub-next-chapter",
    kind: "keys",
    keys: ["arrowright"],
    description: "Next chapter (scrolled layout)",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "epub-previous-chapter",
    kind: "keys",
    keys: ["arrowleft"],
    description: "Previous chapter (scrolled layout)",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "reader-tap-turn",
    kind: "typed",
    keys: ["Tap right side", "Tap left side"],
    description: "Next or previous page (a screenful when scrolling)",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "reader-dismiss",
    kind: "keys",
    keys: ["escape"],
    description: "Dismiss selection, close contents, or exit zen mode",
    category: ShortcutCategory.BookReader,
  },
  {
    id: "quiz-choose-option",
    kind: "keys",
    keys: ["1", "2", "3", "4", "5"],
    description: "Choose answer 1–5",
    category: ShortcutCategory.Quiz,
  },
  {
    id: "quiz-next",
    kind: "keys",
    keys: ["enter", "arrowright"],
    description: "Check answer (Enter) or move to the next question",
    category: ShortcutCategory.Quiz,
  },
  {
    id: "quiz-check-written",
    kind: "keys",
    keys: ["cmd+enter", "ctrl+enter"],
    description: "Check a written answer while typing it",
    category: ShortcutCategory.Quiz,
  },
  {
    id: "quiz-next-anywhere",
    kind: "keys",
    keys: ["cmd+.", "ctrl+."],
    description: "Next question, even while typing",
    category: ShortcutCategory.Quiz,
  },
  {
    id: "quiz-previous",
    kind: "keys",
    keys: ["arrowleft"],
    description: "Previous question",
    category: ShortcutCategory.Quiz,
  },
  {
    id: "concept-map-select",
    kind: "keys",
    keys: ["v"],
    description: "Select tool: drag a box around concepts",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-hand",
    kind: "keys",
    keys: ["h"],
    description: "Hand tool: drag the canvas",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-grow",
    kind: "keys",
    keys: ["alt+arrowup", "alt+arrowdown", "alt+arrowleft", "alt+arrowright"],
    description: "Add a linked concept in that direction",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-edit",
    kind: "keys",
    keys: ["enter"],
    description: "Select a concept or link, then edit its words",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-move",
    kind: "keys",
    keys: ["arrowup", "arrowdown", "arrowleft", "arrowright"],
    description: "Move the selected concepts",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-delete",
    kind: "keys",
    keys: ["delete", "backspace"],
    description: "Delete the selection",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-undo",
    kind: "keys",
    keys: ["cmd+z", "ctrl+z"],
    description: "Undo",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-redo",
    kind: "keys",
    keys: ["cmd+shift+z", "ctrl+shift+z"],
    description: "Redo",
    category: ShortcutCategory.ConceptMap,
  },
  {
    id: "concept-map-dismiss",
    kind: "keys",
    keys: ["escape"],
    description: "Cancel editing or linking, deselect, or exit zen mode",
    category: ShortcutCategory.ConceptMap,
  },
];

export function getShortcutById(id: string): Shortcut | undefined {
  return shortcutRegistry.find((shortcut) => shortcut.id === id);
}

export function getShortcutsByCategory(category: ShortcutCategory): Shortcut[] {
  return shortcutRegistry.filter((shortcut) => shortcut.category === category);
}
