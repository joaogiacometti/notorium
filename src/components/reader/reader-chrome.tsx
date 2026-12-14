"use client";

import { type ReactNode, useEffect, useEffectEvent } from "react";
import { createPortal } from "react-dom";
import { listenForReadingChromeGestures } from "@/components/reader/reading-chrome-gestures";

/**
 * The page's reading controls as a reader sees them. On phones and in zen
 * mode they float over the text and leave while the reader reads on; the
 * text never resizes for them, it keeps `insets` clear instead.
 */
export interface ReaderChrome {
  /** The controls float over the text and leave while reading. */
  floating: boolean;
  hidden: boolean;
  /** Room the floating controls take over the text, in CSS pixels. */
  insets: { top: number; bottom: number };
  onHiddenChange: (hidden: boolean) => void;
  /** Where the reader's toolbar goes: under the title, or at the bottom on phones. */
  toolbarSlot: HTMLElement | null;
}

/**
 * Padding that keeps a reader's content clear of the floating controls.
 * @example <aside style={chromeInsetPadding(chrome)} />
 */
export function chromeInsetPadding(chrome: ReaderChrome) {
  return { paddingTop: chrome.insets.top, paddingBottom: chrome.insets.bottom };
}

/**
 * Lines kept on screen across a screenful turn of scrolling text, so the
 * reader finds their place again.
 */
export const SCREEN_TURN_OVERLAP_PX = 40;

/**
 * The height of a reading area left clear of the floating controls.
 * @example clearReadingHeight(800, chrome); // 680 while the bars show
 */
export function clearReadingHeight(
  height: number,
  chrome: Pick<ReaderChrome, "hidden" | "insets">,
): number {
  return chrome.hidden
    ? height
    : height - chrome.insets.top - chrome.insets.bottom;
}

/**
 * Puts a reader's toolbar (or its placeholder) into the page's controls.
 * @example <ReaderToolbar chrome={chrome}><PdfReaderToolbar … /></ReaderToolbar>
 */
export function ReaderToolbar({
  chrome,
  children,
}: Readonly<{ chrome: ReaderChrome; children: ReactNode }>) {
  return chrome.toolbarSlot ? createPortal(children, chrome.toolbarSlot) : null;
}

const NO_FRAMES: readonly Document[] = [];

/**
 * Hides the floating controls while the reader drags or wheels down the
 * text, and brings them back going up or on a tap.
 *
 * @example useReadingChromeGestures({ chrome, surface: scroller, paused: contentsOpen });
 */
export function useReadingChromeGestures({
  chrome,
  surface,
  frames = NO_FRAMES,
  paused,
}: {
  chrome: ReaderChrome;
  /** The element the text is on; null until it mounts. */
  surface: EventTarget | null;
  /** Documents inside frames that show text too, such as book chapters. */
  frames?: readonly Document[];
  /** A panel the controls open (contents) keeps them on screen. */
  paused: boolean;
}): void {
  const isHidden = useEffectEvent(() => chrome.hidden);
  const change = useEffectEvent((hidden: boolean) => {
    if (hidden !== chrome.hidden) chrome.onHiddenChange(hidden);
  });
  const enabled = chrome.floating && !paused;
  useEffect(() => {
    if (!enabled || !surface) return;
    const stops = [surface, ...frames].map((target) =>
      listenForReadingChromeGestures(target, { hidden: isHidden, change }),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [surface, frames, enabled]);
}
