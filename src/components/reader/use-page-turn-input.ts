"use client";

import { useEffect, useEffectEvent } from "react";
import { useMediaQuery } from "@/components/reader/use-media-query";
import {
  hasSelectionAt,
  isEditableTarget,
  isReaderControl,
} from "@/lib/shortcuts/event-target";
import { isOverlayActive, isOverlayOpen } from "@/lib/shortcuts/overlays";

/** How much of the reading area's width each side's tap zone takes. */
const SIDE_ZONE_RATIO = 0.3;
// Browsers only send the volume keys to pages on some devices, and on a
// computer they are for the volume; reading apps turn pages with them on
// phones and tablets.
const TOUCH_FIRST_QUERY = "(pointer: coarse)";

/**
 * Which side zone of the reading area a point falls in, if either.
 *
 * @example pageSideAt(20, { left: 0, width: 400 }); // "left"
 */
export function pageSideAt(
  x: number,
  area: { left: number; width: number },
): "left" | "right" | null {
  if (!(area.width > 0)) return null;
  const at = (x - area.left) / area.width;
  if (at < SIDE_ZONE_RATIO) return "left";
  return at > 1 - SIDE_ZONE_RATIO ? "right" : null;
}

/**
 * Which way a volume key turns the page: down reads on, as in reading apps.
 * Older browsers name the keys without the `Audio` prefix.
 *
 * @example volumeTurnOf("AudioVolumeDown"); // 1
 */
export function volumeTurnOf(key: string): 1 | -1 | null {
  if (key === "AudioVolumeDown" || key === "VolumeDown") return 1;
  if (key === "AudioVolumeUp" || key === "VolumeUp") return -1;
  return null;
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

function listenOn(
  targets: readonly EventTarget[],
  type: string,
  handler: (event: Event) => void,
  capture = false,
): () => void {
  for (const target of targets) target.addEventListener(type, handler, capture);
  return () => {
    for (const target of targets)
      target.removeEventListener(type, handler, capture);
  };
}

interface PageTurnInputOptions {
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
 * Turns pages from a tap on either side of the text, and from the volume keys
 * on touch devices whose browser passes them on, unless a dialog or menu is
 * open. A tap in the middle, on a link or control, or one that clears a
 * selection or closes a menu is left to the page. Mouse clicks are left
 * alone: a double click selects a word, and its first click must not turn the
 * page under it. A claimed tap is default-prevented, so the reading controls'
 * own tap toggle stands aside.
 *
 * @example usePageTurnInput({ area: scroller, onTurn: turn });
 */
export function usePageTurnInput({
  area,
  frames = NO_FRAMES,
  rtl = false,
  onTurn,
}: PageTurnInputOptions): void {
  const turn = useEffectEvent(onTurn);
  const isRtl = useEffectEvent(() => rtl);
  const volumeKeys = useMediaQuery(TOUCH_FIRST_QUERY);
  const mounted = area !== null;

  useEffect(() => {
    if (!area) return;
    // Read on the press: by the click, the press has already closed the
    // menu or cleared the selection it was for.
    let pressIsOurs = true;
    const targets = [area, ...frames];
    const stopPresses = listenOn(
      targets,
      "pointerdown",
      (event) => {
        pressIsOurs =
          (event as PointerEvent).pointerType !== "mouse" &&
          !isOverlayOpen() &&
          !hasSelectionAt(event.target);
      },
      true,
    );
    const stopClicks = listenOn(
      targets,
      "click",
      (event) => {
        const click = event as MouseEvent;
        if (!pressIsOurs || click.defaultPrevented) return;
        if (isReaderControl(click.target)) return;
        const side = pageSideAt(
          clientXInPage(click),
          area.getBoundingClientRect(),
        );
        if (!side) return;
        click.preventDefault();
        turn((side === "right") !== isRtl() ? 1 : -1);
      },
      true,
    );
    return () => {
      stopPresses();
      stopClicks();
    };
  }, [area, frames]);

  useEffect(() => {
    if (!mounted || !volumeKeys) return;
    return listenOn([window, ...frames], "keydown", (event) => {
      const key = event as KeyboardEvent;
      const direction = volumeTurnOf(key.key);
      if (!direction || key.defaultPrevented) return;
      if (isEditableTarget(key.target) || isOverlayActive(key.target)) return;
      key.preventDefault();
      turn(direction);
    });
  }, [mounted, frames, volumeKeys]);
}
