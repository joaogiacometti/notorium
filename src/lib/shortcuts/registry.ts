import { isReviewSessionPath } from "@/lib/navigation/detail-page-back-link";

export enum ShortcutCategory {
  Global = "global",
  StudyAssistant = "study_assistant",
  NotesEditor = "notes_editor",
  FlashcardReview = "flashcard_review",
  BookReader = "book_reader",
  Quiz = "quiz",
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
  { category: ShortcutCategory.BookReader, label: "EPUB reader" },
  { category: ShortcutCategory.Quiz, label: "Quiz" },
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
    description: "Dismiss the composer command menu",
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
    keys: ["$...$"],
    description: "Type inline LaTeX math",
    category: ShortcutCategory.NotesEditor,
  },
  {
    id: "editor-paste-block-math",
    kind: "typed",
    keys: ["$$...$$"],
    description: "Paste block LaTeX math",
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
    id: "flashcard-exit-session",
    kind: "keys",
    keys: ["escape"],
    description: "Exit review",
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
];

export function getShortcutById(id: string): Shortcut | undefined {
  return shortcutRegistry.find((shortcut) => shortcut.id === id);
}

export function getShortcutsByCategory(category: ShortcutCategory): Shortcut[] {
  return shortcutRegistry.filter((shortcut) => shortcut.category === category);
}

/**
 * Categories whose shortcuts can fire on the given route, so the help dialog
 * can emphasize what is usable on the current page. Global always applies.
 *
 * @example
 * getActiveShortcutCategories("/review"); // [Global, FlashcardReview]
 */
export function getActiveShortcutCategories(
  pathname: string,
): ShortcutCategory[] {
  const active = [ShortcutCategory.Global];
  if (pathname.includes("/documents/notes/")) {
    active.push(ShortcutCategory.NotesEditor);
  }
  if (isReviewSessionPath(pathname)) {
    active.push(ShortcutCategory.FlashcardReview);
  }
  // Files share one route; the EPUB keys simply do nothing in a PDF.
  if (pathname.includes("/documents/files/")) {
    active.push(ShortcutCategory.BookReader);
  }
  if (pathname.includes("/documents/quizzes/")) {
    active.push(ShortcutCategory.Quiz);
  }
  return active;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  return (
    closestFromTarget(target, "input, textarea, select, [contenteditable]") !==
    null
  );
}

/**
 * The nearest element matching `selector` at or above an event's target.
 * Works for nodes inside frames too, such as a book's chapters, which are
 * not this window's `Element`.
 *
 * @example closestFromTarget(event.target, "a, button");
 */
export function closestFromTarget(
  target: EventTarget | null,
  selector: string,
): Element | null {
  if (!target || !("nodeType" in target)) return null;
  const node = target as Node;
  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  return element?.closest(selector) ?? null;
}

const SHORTCUT_KEY_LABELS: Record<string, string> = {
  cmd: "⌘",
  meta: "⌘",
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  enter: "Enter",
  space: "Space",
  escape: "Esc",
  tab: "Tab",
  delete: "Del",
  backspace: "Backspace",
  f10: "F10",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
  pageup: "Page Up",
  pagedown: "Page Down",
};

/**
 * Format a "keys" chord for display: `cmd+shift+z` → `⌘ + Shift + z`.
 *
 * @example
 * formatShortcutKeys(["ctrl+k"]); // ["Ctrl + k"]
 */
export function formatShortcutKeys(keys: string[], isMac = false): string[] {
  return keys.map((chord) =>
    chord
      .split("+")
      .map((part) =>
        part === "alt" && isMac ? "⌥" : (SHORTCUT_KEY_LABELS[part] ?? part),
      )
      .join(" + "),
  );
}

/**
 * Display strings for a shortcut: typed triggers stay verbatim, key chords
 * are platform-formatted.
 *
 * @example
 * displayShortcutKeys(slashTableShortcut); // ["/table"]
 */
export function displayShortcutKeys(
  shortcut: Shortcut,
  isMac = false,
): string[] {
  return shortcut.kind === "typed"
    ? shortcut.keys
    : formatShortcutKeys(shortcut.keys, isMac);
}

const hasModifier = (chord: string, modifier: "cmd" | "meta" | "ctrl") =>
  chord.split("+").includes(modifier);

/**
 * A two-chord pair that only differs by Cmd vs Ctrl, e.g.
 * `["cmd+k", "ctrl+k"]`. Such pairs are platform variants of one binding, not
 * genuine alternatives like `["enter", "space"]`.
 */
function isPlatformChordPair(keys: string[]): boolean {
  if (keys.length !== 2) {
    return false;
  }
  const [first, second] = keys;
  const firstMeta = hasModifier(first, "cmd") || hasModifier(first, "meta");
  const secondMeta = hasModifier(second, "cmd") || hasModifier(second, "meta");
  return (
    (firstMeta && hasModifier(second, "ctrl")) ||
    (secondMeta && hasModifier(first, "ctrl"))
  );
}

/**
 * Display strings for a shortcut, collapsing Cmd/Ctrl platform pairs to the
 * single chord that matches the user's OS so the help dialog never shows both.
 * Genuine alternatives (`enter`/`space`) and typed triggers are kept intact.
 *
 * @example
 * resolvePlatformShortcutKeys(searchShortcut, true); // ["⌘ + k"]
 * resolvePlatformShortcutKeys(searchShortcut, false); // ["Ctrl + k"]
 */
export function resolvePlatformShortcutKeys(
  shortcut: Shortcut,
  isMac: boolean,
): string[] {
  if (shortcut.kind === "typed" || !isPlatformChordPair(shortcut.keys)) {
    return displayShortcutKeys(shortcut, isMac);
  }
  const chord = shortcut.keys.find((candidate) =>
    isMac
      ? hasModifier(candidate, "cmd") || hasModifier(candidate, "meta")
      : hasModifier(candidate, "ctrl"),
  );
  return formatShortcutKeys(chord ? [chord] : shortcut.keys, isMac);
}
