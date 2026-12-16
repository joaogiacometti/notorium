"use client";

import { useEffect, useEffectEvent } from "react";
import { hasSelectionAt, isReaderControl } from "@/lib/shortcuts/event-target";
import { isOverlayOpen } from "@/lib/shortcuts/overlays";

/** How much of the reading area's width each side's tap zone takes. */
const SIDE_ZONE_RATIO = 0.3;

/**
 * Which side zone of the reading area a point falls in, if either.
 *
 * @example pageSideAt(20, { left: 0, width: 400 }); // "left"
 */
function pageSideAt(
  x: number,
  area: { left: number; width: number },
): "left" | "right" | null {
  if (!(area.width > 0)) return null;
  const at = (x - area.left) / area.width;
  if (at < SIDE_ZONE_RATIO) return "left";
  return at > 1 - SIDE_ZONE_RATIO ? "right" : null;
}

interface PageTurnTapsOptions {
  /** The element whose width the tap zones divide; null until it mounts. */
  area: HTMLElement | null;
  /** Turns one page or screenful: 1 forward, -1 back. */
  onTurn: (direction: 1 | -1) => void;
}

/**
 * Turns pages from a tap on either side of the text. A tap in the middle, on
 * a link or control, or one that clears a selection or closes a menu is left
 * to the page. Mouse clicks are left alone: a double click selects a word,
 * and its first click must not turn the page under it. A claimed tap is
 * default-prevented, so the reading controls' own tap toggle stands aside.
 *
 * @example usePageTurnTaps({ area: scroller, onTurn: turn });
 */
export function usePageTurnTaps({ area, onTurn }: PageTurnTapsOptions): void {
  const turn = useEffectEvent(onTurn);

  useEffect(() => {
    if (!area) return;
    // Read on the press: by the click, the press has already closed the
    // menu or cleared the selection it was for.
    let pressIsOurs = true;
    function handlePress(event: PointerEvent) {
      pressIsOurs =
        event.pointerType !== "mouse" &&
        !isOverlayOpen() &&
        !hasSelectionAt(event.target);
    }
    function handleClick(event: MouseEvent) {
      if (!area || !pressIsOurs || event.defaultPrevented) return;
      if (isReaderControl(event.target)) return;
      const side = pageSideAt(event.clientX, area.getBoundingClientRect());
      if (!side) return;
      event.preventDefault();
      turn(side === "right" ? 1 : -1);
    }
    // Capture runs before the reading controls' own tap toggle.
    area.addEventListener("pointerdown", handlePress, true);
    area.addEventListener("click", handleClick, true);
    return () => {
      area.removeEventListener("pointerdown", handlePress, true);
      area.removeEventListener("click", handleClick, true);
    };
  }, [area]);
}
