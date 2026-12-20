"use client";

import { useEffect, useEffectEvent } from "react";
import {
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";
import { getChordKey } from "@/lib/shortcuts/chord-key";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";
import {
  isActivatableTarget,
  isEditableTarget,
} from "@/lib/shortcuts/event-target";
import { isOverlayActive } from "@/lib/shortcuts/overlays";

// Open dialogs, menus, popovers, and listboxes (including shell modals such as
// Ctrl+K search and its create dialogs) own the keyboard over the review
// session behind them. Tooltips (`role="tooltip"`) are intentionally excluded.
// Controls that activate on Enter or Space keep those keys; grading digits and
// Alt chords still work when a review-page control happens to hold focus.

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
      type: "scratchpad";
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
  onToggleScratchpad: () => void;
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
  w: "scratchpad",
};

/**
 * Wires flashcard review keyboard shortcuts for the review session page.
 *
 * @example
 * useFlashcardReviewShortcuts({ shortcutsSuspended, revealed, hasCurrentCard, canUndoReview, isPending, isDialogOpen, onReveal, onEdit, onDelete, onReset, onUndo, onGrade, onExit });
 */
export function useFlashcardReviewShortcuts(
  options: UseFlashcardReviewShortcutsOptions,
) {
  useEscapeLayer({
    enabled: !options.shortcutsSuspended && !options.isDialogOpen,
    tier: "view",
    onEscape: options.onExit,
  });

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
    isActivatableTarget: isActivatableTarget(event.target),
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
  else if (action.type === "scratchpad") options.onToggleScratchpad();
  else options.onGrade(action.grade);
}
