// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import {
  displayShortcutKeys,
  formatShortcutKeys,
  getActiveShortcutCategories,
  getShortcutById,
  getShortcutsByCategory,
  isEditableTarget,
  resolvePlatformShortcutKeys,
  type Shortcut,
  ShortcutCategory,
  shortcutCategorySections,
  shortcutRegistry,
} from "@/lib/shortcuts/registry";

describe("formatShortcutKeys", () => {
  it("formats modifier chords with platform labels", () => {
    expect(formatShortcutKeys(["cmd+k", "ctrl+k"])).toEqual([
      "⌘ + k",
      "Ctrl + k",
    ]);
  });

  it("maps named keys to readable labels", () => {
    expect(formatShortcutKeys(["space", "escape", "tab"])).toEqual([
      "Space",
      "Esc",
      "Tab",
    ]);
  });

  it("formats function-key chords", () => {
    expect(formatShortcutKeys(["alt+f10"])).toEqual(["Alt + F10"]);
  });

  it("formats multi-modifier chords", () => {
    expect(formatShortcutKeys(["cmd+shift+z"])).toEqual(["⌘ + Shift + z"]);
  });
});

describe("displayShortcutKeys", () => {
  it("returns typed triggers verbatim without chord formatting", () => {
    const typed: Shortcut = {
      id: "test-typed",
      kind: "typed",
      keys: ["/table", "$...$", "$$...$$"],
      description: "test",
      category: ShortcutCategory.NotesEditor,
    };
    expect(displayShortcutKeys(typed)).toEqual(["/table", "$...$", "$$...$$"]);
  });

  it("formats key chords for keys shortcuts", () => {
    const chord: Shortcut = {
      id: "test-keys",
      kind: "keys",
      keys: ["ctrl+enter"],
      description: "test",
      category: ShortcutCategory.NotesEditor,
    };
    expect(displayShortcutKeys(chord)).toEqual(["Ctrl + Enter"]);
  });
});

describe("resolvePlatformShortcutKeys", () => {
  const searchShortcut: Shortcut = {
    id: "test-search",
    kind: "keys",
    keys: ["cmd+k", "ctrl+k"],
    description: "Search",
    category: ShortcutCategory.Global,
  };

  it("collapses a Cmd/Ctrl pair to the Cmd chord on Mac", () => {
    expect(resolvePlatformShortcutKeys(searchShortcut, true)).toEqual([
      "⌘ + k",
    ]);
  });

  it("collapses a Cmd/Ctrl pair to the Ctrl chord off Mac", () => {
    expect(resolvePlatformShortcutKeys(searchShortcut, false)).toEqual([
      "Ctrl + k",
    ]);
  });

  it("keeps genuine alternatives that are not platform variants", () => {
    const reveal: Shortcut = {
      id: "test-reveal",
      kind: "keys",
      keys: ["enter", "space"],
      description: "Reveal",
      category: ShortcutCategory.FlashcardReview,
    };
    expect(resolvePlatformShortcutKeys(reveal, true)).toEqual([
      "Enter",
      "Space",
    ]);
  });

  it("returns typed triggers verbatim", () => {
    const typed: Shortcut = {
      id: "test-typed",
      kind: "typed",
      keys: ["/table"],
      description: "Insert table",
      category: ShortcutCategory.NotesEditor,
    };
    expect(resolvePlatformShortcutKeys(typed, false)).toEqual(["/table"]);
  });
});

describe("shortcutRegistry", () => {
  // Only review grading keeps single keys (Space, 1–4): it runs on every card.
  // Quiz answers (1–5) follow it, since choosing runs on every question.
  // Page turns in the paged EPUB layout take Space like every e-reader; they
  // act only while the book has focus.
  it("gives every other key shortcut a modifier or a non-character key", () => {
    const singleKeyIds = new Set([
      "epub-next-page",
      "flashcard-reveal-grade",
      "flashcard-grade-again",
      "flashcard-grade-hard",
      "flashcard-grade-good",
      "flashcard-grade-easy",
      "quiz-choose-option",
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
  it("documents the note link trigger under the notes editor", () => {
    expect(getShortcutsByCategory(ShortcutCategory.NotesEditor)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "editor-note-link", keys: ["[["] }),
      ]),
    );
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
    expect(getActiveShortcutCategories("/flashcards")).toEqual([
      ShortcutCategory.Global,
    ]);
    expect(getActiveShortcutCategories("/flashcards/abc")).toEqual([
      ShortcutCategory.Global,
    ]);
  });

  it("marks the quiz shortcuts active on quiz pages", () => {
    expect(
      getActiveShortcutCategories("/folders/s1/documents/quizzes/q1"),
    ).toEqual([ShortcutCategory.Global, ShortcutCategory.Quiz]);
  });

  it("does not mark document categories active on the folder dashboard", () => {
    expect(getActiveShortcutCategories("/folders/s1")).toEqual([
      ShortcutCategory.Global,
    ]);
  });
});

describe("isEditableTarget", () => {
  it("recognizes fields inside a frame, such as a book's chapter", () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    try {
      const frameDocument = frame.contentDocument;
      if (!frameDocument) throw new Error("Expected a frame document");
      const field = frameDocument.createElement("input");
      frameDocument.body.append(field);

      expect(isEditableTarget(field)).toBe(true);
      expect(isEditableTarget(frameDocument.body)).toBe(false);
    } finally {
      frame.remove();
    }
  });

  it("treats form controls and contenteditable hosts as editable", () => {
    const editingHost = document.createElement("div");
    editingHost.setAttribute("contenteditable", "true");

    expect(isEditableTarget(document.createElement("input"))).toBe(true);
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true);
    expect(isEditableTarget(document.createElement("select"))).toBe(true);
    expect(isEditableTarget(editingHost)).toBe(true);
  });

  it("treats elements and text nodes inside an editing host as editable", () => {
    const editingHost = document.createElement("div");
    editingHost.setAttribute("contenteditable", "true");
    const nestedSpan = document.createElement("span");
    const nestedText = document.createTextNode("label");
    nestedSpan.append(nestedText);
    editingHost.append(nestedSpan);

    expect(isEditableTarget(nestedSpan)).toBe(true);
    expect(isEditableTarget(nestedText)).toBe(true);
  });

  it("treats plain elements and null as not editable", () => {
    expect(isEditableTarget(document.createElement("div"))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});

describe("EPUB reader shortcuts", () => {
  it("documents the EPUB page turns, active on file pages", () => {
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
