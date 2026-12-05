"use client";

import { useEffect } from "react";
import { closestFromTarget, isEditableTarget } from "@/lib/shortcuts/registry";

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
 * `epub-next-page` and `epub-previous-page` in the shortcut registry.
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
    case "ArrowRight":
      return "right";
    case "ArrowLeft":
      return "left";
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
 * Turns pages from the keyboard in the paged layout, whether focus is in the
 * app or inside the book's frame. The scrolled layout keeps the browser's
 * own scrolling keys. Arrows follow the book's direction (right-to-left
 * books turn forward with the left arrow).
 *
 * @example useEpubPageKeys(view, docs, settings.flow === "paginated");
 */
export function useEpubPageKeys(
  view: FoliateView | null,
  docs: readonly Document[],
  enabled: boolean,
): void {
  useEffect(() => {
    if (!view || !enabled) return;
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
      event.preventDefault();
      if (turn === "next") void view.next();
      else if (turn === "previous") void view.prev();
      else if (turn === "left") void view.goLeft();
      else void view.goRight();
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
  }, [view, docs, enabled]);
}
