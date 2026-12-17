import type * as React from "react";

/**
 * Roving focus inside a `role="toolbar"`, per the WAI-ARIA toolbar pattern:
 * arrows move between its buttons, Home and End jump to the ends.
 *
 * @example <div role="toolbar" onKeyDown={moveToolbarFocus}>…</div>
 */
export function moveToolbarFocus(event: React.KeyboardEvent<HTMLDivElement>) {
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    ),
  );
  const target = pickToolbarButton(buttons, event.key);
  if (!target) return;
  event.preventDefault();
  target.focus();
}

function pickToolbarButton(
  buttons: HTMLButtonElement[],
  key: string,
): HTMLButtonElement | undefined {
  const active = document.activeElement;
  const index =
    active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
  const count = buttons.length;
  if (key === "ArrowRight") return buttons[(index + 1) % count];
  if (key === "ArrowLeft") return buttons[(index - 1 + count) % count];
  if (key === "Home") return buttons[0];
  if (key === "End") return buttons.at(-1);
  return undefined;
}
