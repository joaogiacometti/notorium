// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { getActiveShortcutCategories } from "@/lib/shortcuts/active-categories";
import {
  formatShortcutKeys,
  resolvePlatformShortcutKeys,
} from "@/lib/shortcuts/format";
import {
  getShortcutById,
  getShortcutsByCategory,
  shortcutCategorySections,
  shortcutRegistry,
} from "@/lib/shortcuts/registry";
import { ShortcutCategory } from "@/lib/shortcuts/shortcut";

describe("shortcutRegistry", () => {
  // Only review grading keeps single keys (Space, 1–4): it runs on every card.
  // Quiz answers (1–5) follow it, since choosing runs on every question.
  // Page turns in the paged EPUB layout take Space like every e-reader; they
  // act only while the book has focus. The tools of the scratchpad (V, P, E)
  // and of a concept map (V, H) follow drawing apps, only while one is open.
  it("gives every other key shortcut a modifier or a non-character key", () => {
    const singleKeyIds = new Set([
      "epub-next-page",
      "flashcard-reveal-grade",
      "flashcard-grade-again",
      "flashcard-grade-hard",
      "flashcard-grade-good",
      "flashcard-grade-easy",
      "quiz-choose-option",
      "flashcard-scratchpad-select",
      "flashcard-scratchpad-pen",
      "flashcard-scratchpad-eraser",
      "concept-map-select",
      "concept-map-hand",
    ]);
    for (const shortcut of shortcutRegistry) {
      if (shortcut.kind !== "keys" || singleKeyIds.has(shortcut.id)) continue;
      for (const chord of shortcut.keys) {
        expect(chord, shortcut.id).not.toMatch(/^.$/);
        expect(chord, shortcut.id).not.toBe("space");
      }
    }
  });

  it("shows Alt as Option on Mac", () => {
    const edit = shortcutRegistry.find(
      (shortcut) => shortcut.id === "flashcard-edit",
    );
    expect(edit && resolvePlatformShortcutKeys(edit, true)).toEqual(["⌥ + e"]);
    expect(edit && resolvePlatformShortcutKeys(edit, false)).toEqual([
      "Alt + e",
    ]);
  });

  it("documents the assistant commands and their menu controls", () => {
    expect(getShortcutsByCategory(ShortcutCategory.StudyAssistant)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "typed", keys: ["/new"] }),
        expect.objectContaining({ kind: "typed", keys: ["/bypass"] }),
        expect.objectContaining({ kind: "keys", keys: ["enter"] }),
        expect.objectContaining({
          kind: "keys",
          keys: ["arrowup", "arrowdown"],
        }),
        expect.objectContaining({ kind: "keys", keys: ["escape"] }),
      ]),
    );
    expect(formatShortcutKeys(["arrowup", "arrowdown"])).toEqual(["↑", "↓"]);
  });
  it("documents the note link and code language keys under the notes editor", () => {
    expect(getShortcutsByCategory(ShortcutCategory.NotesEditor)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "editor-note-link", keys: ["[["] }),
        expect.objectContaining({
          id: "editor-code-language",
          keys: ["alt+enter"],
        }),
      ]),
    );
  });

  it("documents typing $$...$$ for inline math and how pasting differs", () => {
    expect(getShortcutById("editor-inline-math")).toMatchObject({
      kind: "typed",
      keys: ["$$...$$"],
      description: "Type inline LaTeX math",
      category: ShortcutCategory.NotesEditor,
    });
    expect(getShortcutById("editor-paste-block-math")).toMatchObject({
      kind: "typed",
      keys: ["$...$", "$$...$$"],
      description: "Paste inline ($...$) or block ($$...$$) LaTeX math",
      category: ShortcutCategory.NotesEditor,
    });
  });

  it("has at least one shortcut in every displayed category", () => {
    for (const section of shortcutCategorySections) {
      expect(getShortcutsByCategory(section.category).length).toBeGreaterThan(
        0,
      );
    }
  });

  it("only uses categories that the help dialog displays", () => {
    const displayed = new Set(
      shortcutCategorySections.map((section) => section.category),
    );
    for (const shortcut of shortcutRegistry) {
      expect(displayed.has(shortcut.category)).toBe(true);
    }
  });

  it("has unique ids", () => {
    const ids = shortcutRegistry.map((shortcut) => shortcut.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lists one search and command shortcut under Global", () => {
    const shortcuts = getShortcutsByCategory(ShortcutCategory.Global);
    expect(shortcuts.find((item) => item.id === "global-search")).toMatchObject(
      {
        kind: "keys",
        keys: ["cmd+k", "ctrl+k"],
        description: "Search and run commands",
      },
    );
  });

  it("lists the toggle-sidebar shortcut under Global", () => {
    const shortcut = getShortcutsByCategory(ShortcutCategory.Global).find(
      (item) => item.id === "global-toggle-sidebar",
    );
    expect(shortcut).toMatchObject({
      kind: "keys",
      keys: ["cmd+b", "ctrl+b"],
      description: "Toggle sidebar",
    });
  });

  it("lists the study-later shortcut under flashcard review", () => {
    const shortcut = getShortcutsByCategory(
      ShortcutCategory.FlashcardReview,
    ).find((item) => item.id === "flashcard-study-later");
    expect(shortcut).toMatchObject({ kind: "keys", keys: ["alt+l"] });
  });

  it("lists the archive shortcut under flashcard review", () => {
    const shortcut = getShortcutsByCategory(
      ShortcutCategory.FlashcardReview,
    ).find((item) => item.id === "flashcard-archive");
    expect(shortcut).toMatchObject({ kind: "keys", keys: ["alt+a"] });
  });

  it("lists the read-front-aloud shortcut under flashcard review", () => {
    const shortcut = getShortcutsByCategory(
      ShortcutCategory.FlashcardReview,
    ).find((item) => item.id === "flashcard-speak-front");
    expect(shortcut).toMatchObject({ kind: "keys", keys: ["alt+s"] });
  });

  it("lists the toggle-assistant shortcut under Global", () => {
    const shortcut = getShortcutsByCategory(ShortcutCategory.Global).find(
      (item) => item.id === "global-toggle-assistant",
    );
    expect(shortcut).toMatchObject({
      kind: "keys",
      keys: ["cmd+j", "ctrl+j"],
      description: "Toggle assistant",
    });
  });

  it("describes quiz answer keys as 1–5 to match on-screen labels", () => {
    const shortcut = getShortcutsByCategory(ShortcutCategory.Quiz).find(
      (item) => item.id === "quiz-choose-option",
    );
    expect(shortcut).toMatchObject({
      kind: "keys",
      keys: ["1", "2", "3", "4", "5"],
      description: "Choose answer 1–5",
    });
  });

  it("describes quiz-next as checking with Enter or moving to the next question", () => {
    const shortcut = getShortcutsByCategory(ShortcutCategory.Quiz).find(
      (item) => item.id === "quiz-next",
    );
    expect(shortcut).toMatchObject({
      kind: "keys",
      keys: ["enter", "arrowright"],
      description: "Check answer (Enter) or move to the next question",
    });
  });

  it("describes layered Escape behavior in flashcard review", () => {
    expect(getShortcutById("flashcard-scratchpad-deselect")).toMatchObject({
      kind: "keys",
      keys: ["escape"],
      description: "Scratchpad: deselect ink, then close scratchpad",
      category: ShortcutCategory.FlashcardReview,
    });
    expect(getShortcutById("flashcard-exit-session")).toMatchObject({
      kind: "keys",
      keys: ["escape"],
      description: "Close card editor, then exit review",
      category: ShortcutCategory.FlashcardReview,
    });
  });

  it("checks a written quiz answer with Ctrl/⌘ + Enter, since Enter adds a line", () => {
    expect(getShortcutById("quiz-check-written")).toMatchObject({
      kind: "keys",
      keys: ["cmd+enter", "ctrl+enter"],
      category: ShortcutCategory.Quiz,
    });
  });
});

describe("getShortcutById", () => {
  it("returns the registered shortcut for an id", () => {
    expect(getShortcutById("global-search")?.keys).toEqual(["cmd+k", "ctrl+k"]);
  });

  it("returns undefined for an unknown id", () => {
    expect(getShortcutById("not-a-shortcut")).toBeUndefined();
  });
});

describe("getActiveShortcutCategories", () => {
  it("always includes Global", () => {
    expect(getActiveShortcutCategories("/folders")).toEqual([
      ShortcutCategory.Global,
    ]);
  });

  it("marks the notes editor active on note detail pages", () => {
    expect(
      getActiveShortcutCategories("/folders/s1/documents/notes/n1"),
    ).toEqual([ShortcutCategory.Global, ShortcutCategory.NotesEditor]);
  });

  it("marks flashcard review active only on the review route", () => {
    expect(getActiveShortcutCategories("/review")).toEqual([
      ShortcutCategory.Global,
      ShortcutCategory.FlashcardReview,
    ]);
  });

  it("marks the flashcard editor active where cards are written", () => {
    for (const path of ["/flashcards", "/flashcards/abc"]) {
      expect(getActiveShortcutCategories(path)).toEqual([
        ShortcutCategory.Global,
        ShortcutCategory.FlashcardEditor,
      ]);
    }
  });

  it("marks the quiz shortcuts active on quiz pages", () => {
    expect(
      getActiveShortcutCategories("/folders/s1/documents/quizzes/q1"),
    ).toEqual([ShortcutCategory.Global, ShortcutCategory.Quiz]);
  });

  it("marks the concept map shortcuts active on map pages", () => {
    expect(
      getActiveShortcutCategories("/folders/s1/documents/maps/m1"),
    ).toEqual([ShortcutCategory.Global, ShortcutCategory.ConceptMap]);
  });

  it("does not mark document categories active on the folder dashboard", () => {
    expect(getActiveShortcutCategories("/folders/s1")).toEqual([
      ShortcutCategory.Global,
    ]);
  });
});

describe("EPUB and PDF reader shortcuts", () => {
  it("documents the page turns, active on file pages", () => {
    expect(getShortcutsByCategory(ShortcutCategory.BookReader)).toEqual([
      expect.objectContaining({
        id: "epub-next-page",
        keys: ["arrowright", "pagedown", "space"],
      }),
      expect.objectContaining({
        id: "epub-previous-page",
        keys: ["arrowleft", "pageup", "shift+space"],
      }),
      expect.objectContaining({
        id: "epub-next-chapter",
        keys: ["arrowright"],
      }),
      expect.objectContaining({
        id: "epub-previous-chapter",
        keys: ["arrowleft"],
      }),
      expect.objectContaining({
        id: "reader-tap-turn",
        keys: ["Tap right side", "Tap left side"],
      }),
      expect.objectContaining({
        id: "reader-dismiss",
        keys: ["escape"],
      }),
    ]);
    expect(
      getActiveShortcutCategories("/folders/f/documents/files/e"),
    ).toContain(ShortcutCategory.BookReader);
    expect(formatShortcutKeys(["arrowright", "pagedown"])).toEqual([
      "→",
      "Page Down",
    ]);
  });
});
