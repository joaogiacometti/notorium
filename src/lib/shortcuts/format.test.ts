import { describe, expect, it } from "vitest";
import {
  displayShortcutKeys,
  formatShortcutKeys,
  labelWithShortcut,
  resolvePlatformShortcutKeys,
} from "@/lib/shortcuts/format";
import { type Shortcut, ShortcutCategory } from "@/lib/shortcuts/shortcut";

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

describe("labelWithShortcut", () => {
  it("shows the registered chord for the user's platform", () => {
    const id = "flashcard-scratchpad-undo";
    expect(labelWithShortcut("Undo", id, true)).toBe("Undo (⌘ + z)");
    expect(labelWithShortcut("Undo", id, false)).toBe("Undo (Ctrl + z)");
    expect(labelWithShortcut("Undo", undefined, false)).toBe("Undo");
  });
});
