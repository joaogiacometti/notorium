import { describe, expect, it } from "vitest";
import { getFlashcardReviewShortcutAction } from "@/features/flashcard-review/shortcuts";

const defaultInput = {
  key: "Enter",
  code: "Enter",
  altKey: false,
  ctrlOrMetaKey: false,
  revealed: false,
  hasCurrentCard: true,
  canUndoReview: true,
  isPending: false,
  isDialogOpen: false,
  isEditableTarget: false,
  isRepeat: false,
} as const;

// macOS Option changes `key` (Option+E is a dead key), so chords match `code`.
function alt(code: string) {
  return { key: "Dead", code, altKey: true };
}

describe("getFlashcardReviewShortcutAction", () => {
  it("reveals the back on Enter when the answer is hidden", () => {
    expect(getFlashcardReviewShortcutAction(defaultInput)).toEqual({
      type: "reveal",
    });
  });

  it("grades good on Enter when the answer is visible", () => {
    expect(
      getFlashcardReviewShortcutAction({ ...defaultInput, revealed: true }),
    ).toEqual({ type: "grade", grade: "good" });
  });

  it("reveals and grades good on Space", () => {
    expect(
      getFlashcardReviewShortcutAction({ ...defaultInput, key: " " }),
    ).toEqual({ type: "reveal" });
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        key: " ",
        revealed: true,
      }),
    ).toEqual({ type: "grade", grade: "good" });
  });

  it("maps 1 through 4 to grades when revealed, without Alt", () => {
    const grades = ["again", "hard", "good", "easy"];
    for (const [index, grade] of grades.entries()) {
      expect(
        getFlashcardReviewShortcutAction({
          ...defaultInput,
          key: String(index + 1),
          code: `Digit${index + 1}`,
          revealed: true,
        }),
      ).toEqual({ type: "grade", grade });
    }
  });

  it("ignores grade keys while the answer is hidden", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        key: "1",
        code: "Digit1",
      }),
    ).toBeNull();
  });

  it("maps Alt+letter chords to card actions, before or after reveal", () => {
    const actions = {
      KeyE: "edit",
      KeyD: "delete",
      KeyR: "reset",
      KeyL: "studyLater",
      KeyA: "archive",
      KeyS: "speak",
      KeyW: "scratchpad",
    };
    for (const [code, type] of Object.entries(actions)) {
      for (const revealed of [false, true]) {
        expect(
          getFlashcardReviewShortcutAction({
            ...defaultInput,
            ...alt(code),
            revealed,
          }),
        ).toEqual({ type });
      }
    }
  });

  it("undoes the last review on Alt+U, even with no current card", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyU"),
        hasCurrentCard: false,
      }),
    ).toEqual({ type: "undo" });
  });

  it("ignores Alt+U when there is nothing to undo", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyU"),
        canUndoReview: false,
      }),
    ).toBeNull();
  });

  it("ignores card-action letters without Alt", () => {
    for (const key of ["e", "d", "r", "u", "l", "a", "?"]) {
      expect(
        getFlashcardReviewShortcutAction({
          ...defaultInput,
          key,
          code: "",
          revealed: true,
        }),
      ).toBeNull();
    }
  });

  it("ignores Alt chords combined with Ctrl or Cmd", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyE"),
        ctrlOrMetaKey: true,
      }),
    ).toBeNull();
  });

  it("ignores shortcuts when no current card is available", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        hasCurrentCard: false,
      }),
    ).toBeNull();
  });

  it.each([
    ["a review mutation is pending", { isPending: true }],
    ["the edit dialog is open", { isDialogOpen: true }],
    ["the focused target is editable", { isEditableTarget: true }],
    ["the keydown repeats", { isRepeat: true }],
  ])("ignores shortcuts while %s", (_label, state) => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyE"),
        ...state,
      }),
    ).toBeNull();
  });

  it("ignores Enter and Space when an activatable control has focus, while keeping grade digits and Alt chords", () => {
    for (const key of ["Enter", " "]) {
      for (const revealed of [false, true]) {
        expect(
          getFlashcardReviewShortcutAction({
            ...defaultInput,
            key,
            revealed,
            isActivatableTarget: true,
          }),
        ).toBeNull();
      }
    }

    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        key: "2",
        code: "Digit2",
        revealed: true,
        isActivatableTarget: true,
      }),
    ).toEqual({ type: "grade", grade: "hard" });
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyS"),
        isActivatableTarget: true,
      }),
    ).toEqual({ type: "speak" });
  });

  it("ignores unrelated chords", () => {
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        ...alt("KeyZ"),
        revealed: true,
      }),
    ).toBeNull();
  });

  it("follows the typed letter on other layouts", () => {
    // AZERTY: the key labeled A sits where QWERTY has Q.
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        key: "a",
        code: "KeyQ",
        altKey: true,
      }),
    ).toEqual({ type: "archive" });
    expect(
      getFlashcardReviewShortcutAction({
        ...defaultInput,
        key: "q",
        code: "KeyA",
        altKey: true,
      }),
    ).toBeNull();
  });

  it("falls back to the physical key when Alt changes the character", () => {
    // macOS Option+E types a dead key.
    expect(
      getFlashcardReviewShortcutAction({ ...defaultInput, ...alt("KeyE") }),
    ).toEqual({ type: "edit" });
  });
});
