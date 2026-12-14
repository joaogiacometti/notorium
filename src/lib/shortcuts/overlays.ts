import { closestFromTarget } from "@/lib/shortcuts/event-target";

const OPEN_OVERLAY_SELECTOR = ["dialog", "alertdialog", "menu", "listbox"]
  .map((role) => `[role="${role}"]:not([data-state="closed"])`)
  .join(", ");

/**
 * Whether a dialog, menu, or list popup is open outside the assistant. The
 * assistant keeps its panel mounted while minimized, so a slash menu inside
 * it does not count once focus has left the panel.
 *
 * @example if (isOverlayOpen()) return;
 */
export function isOverlayOpen(): boolean {
  for (const overlay of document.querySelectorAll(OPEN_OVERLAY_SELECTOR)) {
    if (!overlay.closest("[data-study-assistant], [hidden]")) return true;
  }
  return false;
}

/**
 * Whether page shortcuts should stand aside for this key event: it comes
 * from inside the assistant, or an overlay is open.
 *
 * @example if (isOverlayActive(event.target)) return;
 */
export function isOverlayActive(target: EventTarget | null): boolean {
  return (
    closestFromTarget(target, "[data-study-assistant]") !== null ||
    isOverlayOpen()
  );
}
