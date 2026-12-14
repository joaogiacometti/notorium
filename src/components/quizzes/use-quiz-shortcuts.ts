"use client";

import { useEffect, useRef } from "react";
import {
  closestFromTarget,
  isEditableTarget,
} from "@/lib/shortcuts/event-target";
import { isOverlayActive, isOverlayOpen } from "@/lib/shortcuts/overlays";

interface QuizShortcutHandlers {
  /** Choose the option shown at this position (0 for the first). */
  onChoose: (displayIndex: number) => void;
  /** Check the current answer, or move on once checked. */
  onConfirm: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

/**
 * Quiz keys from the shortcut registry: 1–5 choose an answer, Enter checks the
 * selected answer or moves on once checked (finishing on the last question),
 * → moves on, ← goes back. Those are ignored while typing, with a modifier
 * held, or from the assistant; Ctrl/⌘ + Enter checks from a written answer's
 * box, and Ctrl/⌘ + . moves on from anywhere, the assistant's composer
 * included. Nothing runs while a dialog or menu is open,
 * or with `enabled` off.
 *
 * @example useQuizShortcuts(phase === "question", 4, { onChoose, onConfirm, onNext, onPrevious });
 */
export function useQuizShortcuts(
  enabled: boolean,
  optionCount: number,
  handlers: QuizShortcutHandlers,
): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (isOverlayOpen()) return;
      if (isNextAnywhere(event)) {
        event.preventDefault();
        latest.current.onNext();
        return;
      }
      if (isCheckWritten(event)) {
        event.preventDefault();
        latest.current.onConfirm();
        return;
      }
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isEditableTarget(event.target) ||
        isOverlayActive(event.target)
      ) {
        return;
      }
      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= optionCount) {
        event.preventDefault();
        latest.current.onChoose(digit - 1);
      } else if (isQuizEnter(event)) {
        event.preventDefault();
        latest.current.onConfirm();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        latest.current.onNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        latest.current.onPrevious();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, optionCount]);
}

function isNextAnywhere(event: KeyboardEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.key === "." &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey
  );
}

// Enter adds a line in a written answer, so checking it takes Ctrl/⌘.
function isCheckWritten(event: KeyboardEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.key === "Enter" &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    closestFromTarget(event.target, "[data-quiz-answer]") !== null
  );
}

// Enter on a focused control other than an answer option keeps its own
// action (Previous, Finish); on an option it moves on instead of re-choosing.
function isQuizEnter(event: KeyboardEvent): boolean {
  if (event.key !== "Enter") return false;
  const target = event.target;
  if (!(target instanceof Element)) return true;
  const control = target.closest("button, a, [role='button']");
  return !control || control.hasAttribute("data-quiz-option");
}
