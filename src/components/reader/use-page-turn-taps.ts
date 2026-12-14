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

// A click inside a frame (a book's chapter) is placed in that frame, whose
// pages a fixed-layout book scales to fit.
function clientXInPage(event: MouseEvent): number {
  const frame = (event.view as Window | null)?.frameElement as
    | HTMLElement
    | null
    | undefined;
  if (!frame) return event.clientX;
  const box = frame.getBoundingClientRect();
  const scale = frame.offsetWidth > 0 ? box.width / frame.offsetWidth : 1;
  return box.left + event.clientX * scale;
}

interface PageTurnTapsOptions {
  /** The element whose width the tap zones divide; null until it mounts. */
  area: HTMLElement | null;
  /** Documents inside frames that show the text too, such as book chapters. */
  frames?: readonly Document[];
  /** Right-to-left text reads on with the left side. */
  rtl?: boolean;
  /** Turns one page or screenful: 1 forward, -1 back. */
  onTurn: (direction: 1 | -1) => void;
}

const NO_FRAMES: readonly Document[] = [];

/**
 * Turns pages from a tap on either side of the text. A tap in the middle, on
 * a link or control, or one that clears a selection or closes a menu is left
 * to the page. Mouse clicks are left alone: a double click selects a word,
 * and its first click must not turn the page under it. A claimed tap is
 * default-prevented, so the reading controls' own tap toggle stands aside.
 *
 * @example usePageTurnTaps({ area: scroller, onTurn: turn });
 */
export function usePageTurnTaps({
  area,
  frames = NO_FRAMES,
  rtl = false,
  onTurn,
}: PageTurnTapsOptions): void {
  const turn = useEffectEvent(onTurn);
  const isRtl = useEffectEvent(() => rtl);

  useEffect(() => {
    if (!area) return;
    // Read on the press: by the click, the press has already closed the
    // menu or cleared the selection it was for.
    let pressIsOurs = true;
    function handlePress(event: Event) {
      pressIsOurs =
        (event as PointerEvent).pointerType !== "mouse" &&
        !isOverlayOpen() &&
        !hasSelectionAt(event.target);
    }
    function handleClick(event: Event) {
      const click = event as MouseEvent;
      if (!area || !pressIsOurs || click.defaultPrevented) return;
      if (isReaderControl(click.target)) return;
      const side = pageSideAt(
        clientXInPage(click),
        area.getBoundingClientRect(),
      );
      if (!side) return;
      click.preventDefault();
      turn((side === "right") !== isRtl() ? 1 : -1);
    }
    // Capture runs before the reading controls' own tap toggle.
    const targets = [area, ...frames];
    for (const target of targets) {
      target.addEventListener("pointerdown", handlePress, true);
      target.addEventListener("click", handleClick, true);
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener("pointerdown", handlePress, true);
        target.removeEventListener("click", handleClick, true);
      }
    };
  }, [area, frames]);
}
