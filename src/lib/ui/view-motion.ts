import { flushSync } from "react-dom";

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

let motionId = 0;
let updatePending = false;
const motionKinds = new Set<string>();

/**
 * Applies a state change inside a view transition so CSS can animate the old
 * view out and the new one in. `kind` and `value` land on `<html>` as
 * `data-view-motion` and `data-<kind>` for the duration; globals.css keys each
 * motion off them. The change itself is applied at once, and browsers without
 * view transitions just apply it.
 *
 * @example runViewMotion("review-exit", "good", () => grade("good"))
 */
export function runViewMotion(kind: string, value: string, update: () => void) {
  if (
    typeof document.startViewTransition !== "function" ||
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  ) {
    update();
    return;
  }
  // The update lands a frame later. Until then handlers still see the old
  // state, so a second tap would act on it again (grade the same card twice).
  if (updatePending) return;
  updatePending = true;

  // Set before the old view is captured so styles keyed on it are in it.
  const id = String(++motionId);
  const root = document.documentElement;
  // One motion at a time: a newer one replaces any still running.
  for (const name of motionKinds) root.removeAttribute(name);
  motionKinds.add(`data-${kind}`);
  root.dataset.viewMotion = id;
  root.setAttribute(`data-${kind}`, value);
  const transition = document.startViewTransition(() => {
    updatePending = false;
    flushSync(update);
  });
  void transition.finished.finally(() => {
    // A newer motion may have skipped this one; its attributes stay.
    if (root.dataset.viewMotion !== id) return;
    root.removeAttribute(`data-${kind}`);
    delete root.dataset.viewMotion;
  });
}
