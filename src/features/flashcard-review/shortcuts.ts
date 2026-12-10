"use client";

import { useEffect, useEffectEvent } from "react";
import {
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";
import { closestFromTarget, isEditableTarget } from "@/lib/shortcuts/registry";

// Open dialogs, menus, popovers, and listboxes (including shell modals such as
// Ctrl+K search and its create dialogs) own the keyboard over the review
// session behind them. Tooltips (`role="tooltip"`) are intentionally excluded.
const OPEN_OVERLAY_SELECTOR = ["dialog", "alertdialog", "menu", "listbox"]
  .map((role) => `[role="${role}"]:not([data-state="closed"])`)
  .join(", ");

// Controls that activate on Enter or Space keep those keys; grading digits and
// Alt chords still work when a review-page control happens to hold focus.
const ACTIVATABLE_TARGET_SELECTOR =
  'a[href], button, summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="combobox"], [role="tab"]';

export type FlashcardReviewShortcutAction =
  | {
      type: "reveal";
    }
  | {
      type: "edit";
    }
  | {
      type: "delete";
    }
  | {
      type: "reset";
    }
  | {
      type: "undo";
    }
  | {
      type: "studyLater";
    }
  | {
      type: "archive";
    }
  | {
      type: "speak";
    }
  | {
      type: "grade";
      grade: ReviewGrade;
    };

interface GetFlashcardReviewShortcutActionInput {
  key: string;
  /** Physical key (`KeyE`, `Digit1`), used when Alt changes `key`. */
  code: string;
  altKey: boolean;
  ctrlOrMetaKey: boolean;
  revealed: boolean;
  hasCurrentCard: boolean;
  canUndoReview: boolean;
  isPending: boolean;
  isDialogOpen: boolean;
  isEditableTarget: boolean;
  isActivatableTarget?: boolean;
  isRepeat: boolean;
}

interface UseFlashcardReviewShortcutsOptions {
  shortcutsSuspended: boolean;
  revealed: boolean;
  hasCurrentCard: boolean;
  canUndoReview: boolean;
  isPending: boolean;
  isDialogOpen: boolean;
  onReveal: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReset: () => void;
  onUndo: () => void;
  onToggleStudyLater: () => void;
  onArchive: () => void;
  /** Omit when the current card does not read its front aloud. */
  onSpeak?: () => void;
  onGrade: (grade: ReviewGrade) => void;
  onExit: () => void;
}

// 1 to 4 grade, in the order of `reviewGradeValues`.
const gradeKeyMap: Record<string, ReviewGrade> = Object.fromEntries(
  reviewGradeValues.map((grade, index) => [String(index + 1), grade]),
) as Record<string, ReviewGrade>;

// Alt+letter card actions. Only grading keeps single keys (see below).
const cardActionKeyMap: Record<
  string,
  Exclude<FlashcardReviewShortcutAction["type"], "reveal" | "grade" | "undo">
> = {
  e: "edit",
  d: "delete",
  r: "reset",
  l: "studyLater",
  a: "archive",
  s: "speak",
};

/**
 * The letter an Alt chord names. The typed character wins, so other layouts
 * match their key labels; when Alt turns it into something else (macOS Option
 * dead keys), the physical key decides.
 */
function getChordKey(key: string, code: string): string {
  if (/^[a-z]$/i.test(key)) {
    return key.toLowerCase();
  }
  return /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() ?? "";
}

/**
 * Wires flashcard review keyboard shortcuts for the review session page.
 *
 * @example
 * useFlashcardReviewShortcuts({ shortcutsSuspended, revealed, hasCurrentCard, canUndoReview, isPending, isDialogOpen, onReveal, onEdit, onDelete, onReset, onUndo, onGrade, onExit });
 */
export function useFlashcardReviewShortcuts(
  options: UseFlashcardReviewShortcutsOptions,
) {
  const handleReviewKeyDown = useEffectEvent((event: KeyboardEvent) => {
    handleFlashcardReviewKeyDown(event, options);
  });

  useEffect(() => {
    document.addEventListener("keydown", handleReviewKeyDown);
    return () => document.removeEventListener("keydown", handleReviewKeyDown);
  }, []);
}

export function getFlashcardReviewShortcutAction({
  key,
  code,
  altKey,
  ctrlOrMetaKey,
  revealed,
  hasCurrentCard,
  canUndoReview,
  isPending,
  isDialogOpen,
  isEditableTarget,
  isActivatableTarget = false,
  isRepeat,
}: GetFlashcardReviewShortcutActionInput): FlashcardReviewShortcutAction | null {
  if (
    isPending ||
    isDialogOpen ||
    isEditableTarget ||
    ctrlOrMetaKey ||
    isRepeat
  ) {
    return null;
  }

  // Revealing and grading run on every card, so they keep single keys:
  // Enter or Space, then 1 to 4. Everything else needs Alt.
  if (!altKey) {
    if (!hasCurrentCard) return null;
    if (key === "Enter" || key === " ") {
      if (isActivatableTarget) return null;
      return revealed ? { type: "grade", grade: "good" } : { type: "reveal" };
    }
    const grade = revealed ? gradeKeyMap[key] : undefined;
    return grade ? { type: "grade", grade } : null;
  }

  const chordKey = getChordKey(key, code);

  // Undo stays available after the last card is graded, when no card is shown.
  if (chordKey === "u") {
    return canUndoReview ? { type: "undo" } : null;
  }

  if (!hasCurrentCard) {
    return null;
  }

  const cardAction = cardActionKeyMap[chordKey];
  return cardAction ? { type: cardAction } : null;
}

function isOverlayActive(target: EventTarget | null): boolean {
  if (closestFromTarget(target, "[data-study-assistant]") !== null) {
    return true;
  }
  for (const overlay of document.querySelectorAll(OPEN_OVERLAY_SELECTOR)) {
    // The assistant keeps its panel mounted while minimized, so a slash menu
    // inside it must not suspend review shortcuts once focus leaves the panel.
    if (!overlay.closest("[data-study-assistant], [hidden]")) {
      return true;
    }
  }
  return false;
}

function handleFlashcardReviewKeyDown(
  event: KeyboardEvent,
  options: UseFlashcardReviewShortcutsOptions,
) {
  if (
    options.shortcutsSuspended ||
    options.isDialogOpen ||
    event.defaultPrevented ||
    isOverlayActive(event.target)
  ) {
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    options.onExit();
    return;
  }
  const action = getFlashcardReviewShortcutAction({
    key: event.key,
    code: event.code,
    altKey: event.altKey,
    ctrlOrMetaKey: event.ctrlKey || event.metaKey,
    revealed: options.revealed,
    hasCurrentCard: options.hasCurrentCard,
    canUndoReview: options.canUndoReview,
    isPending: options.isPending,
    isDialogOpen: false,
    isEditableTarget: isEditableTarget(event.target),
    isActivatableTarget:
      closestFromTarget(event.target, ACTIVATABLE_TARGET_SELECTOR) !== null,
    isRepeat: event.repeat,
  });
  if (!action) return;
  event.preventDefault();
  runFlashcardReviewShortcutAction(action, options);
}

function runFlashcardReviewShortcutAction(
  action: FlashcardReviewShortcutAction,
  options: UseFlashcardReviewShortcutsOptions,
) {
  if (action.type === "reveal") options.onReveal();
  else if (action.type === "edit") options.onEdit();
  else if (action.type === "delete") options.onDelete();
  else if (action.type === "reset") options.onReset();
  else if (action.type === "undo") options.onUndo();
  else if (action.type === "studyLater") options.onToggleStudyLater();
  else if (action.type === "archive") options.onArchive();
  else if (action.type === "speak") options.onSpeak?.();
  else options.onGrade(action.grade);
}
