"use client";

import { useEffect, useEffectEvent } from "react";
import {
  closestFromTarget,
  isEditableTarget,
} from "@/lib/shortcuts/event-target";

// Widgets that use these keys themselves. Space also presses a focused link
// or button, while arrows on one (say, the settings button once its panel
// closes) still turn the page.
const OWNS_ARROWS =
  "select, [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']";
const OWNS_SPACE = `${OWNS_ARROWS}, a, button`;

function isControlTarget(target: EventTarget | null, key: string): boolean {
  return (
    closestFromTarget(target, key === " " ? OWNS_SPACE : OWNS_ARROWS) !== null
  );
}

/**
 * Which way a key turns the page in the paged layout, if it does:
 * `epub-next-page` and `epub-previous-page` in the shortcut registry. While
 * scrolled, only the side arrows act (`epub-next-chapter`,
 * `epub-previous-chapter`).
 *
 * @example pageTurnOf(new KeyboardEvent("keydown", { key: "PageDown" })); // "next"
 */
export function pageTurnOf(
  event: Pick<
    KeyboardEvent,
    "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey"
  >,
): "next" | "previous" | "left" | "right" | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key) {
    // Shift with an arrow extends a text selection.
    case "ArrowRight":
      return event.shiftKey ? null : "right";
    case "ArrowLeft":
      return event.shiftKey ? null : "left";
    case "PageDown":
      return "next";
    case "PageUp":
      return "previous";
    case " ":
      return event.shiftKey ? "previous" : "next";
    default:
      return null;
  }
}

/**
 * Steps through the book from the keyboard, whether focus is in the app or
 * inside the book's frame, through the reader's own `step` (by page when
 * paged, by chapter when scrolled). The scrolled layout keeps the browser's
 * own scrolling keys, so only its side arrows step. Arrows follow the book's
 * direction (right-to-left books go forward with the left arrow).
 *
 * @example useEpubPageKeys(view, docs, paged, step);
 */
export function useEpubPageKeys(
  view: FoliateView | null,
  docs: readonly Document[],
  paged: boolean,
  onStep: (direction: 1 | -1) => void,
): void {
  const step = useEffectEvent(onStep);
  useEffect(() => {
    if (!view) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (
        isEditableTarget(event.target) ||
        isControlTarget(event.target, event.key)
      ) {
        return;
      }
      const turn = pageTurnOf(event);
      if (!turn) return;
      const side = turn === "left" || turn === "right";
      if (!paged && !side) return;
      event.preventDefault();
      const forward = side
        ? (turn === "right") !== (view.book.dir === "rtl")
        : turn === "next";
      step(forward ? 1 : -1);
    };
    const targets: EventTarget[] = [window, ...docs];
    for (const target of targets) {
      target.addEventListener("keydown", handleKeyDown as EventListener);
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener("keydown", handleKeyDown as EventListener);
      }
    };
  }, [view, docs, paged]);
}
