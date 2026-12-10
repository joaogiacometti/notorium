"use client";

import { useState } from "react";
import {
  readDeviceSetting,
  writeDeviceSetting,
} from "@/components/reader/device-setting";
import {
  isPaperColor,
  type PaperColor,
} from "@/components/reader/paper-colors";

const EPUB_FLOWS = ["scrolled", "paginated"] as const;
const EPUB_PAGES_PER_VIEW = ["1", "2"] as const;

/** The fonts and column widths a reader can pick, with their labels. */
export const EPUB_FONTS = [
  { id: "original", label: "Original" },
  { id: "atkinson", label: "Hyperlegible" },
  { id: "opendyslexic", label: "OpenDyslexic" },
] as const;
export const EPUB_COLUMN_WIDTHS = [
  { id: "narrow", label: "Narrow" },
  { id: "medium", label: "Medium" },
  { id: "wide", label: "Wide" },
] as const;

type EpubFlow = (typeof EPUB_FLOWS)[number];
type EpubPagesPerView = (typeof EPUB_PAGES_PER_VIEW)[number];
export type EpubFont = (typeof EPUB_FONTS)[number]["id"];
export type EpubColumnWidth = (typeof EPUB_COLUMN_WIDTHS)[number]["id"];

export interface EpubViewSettings {
  flow: EpubFlow;
  pagesPerView: EpubPagesPerView;
  /** Text size as a percentage of the book's own. */
  fontScale: number;
  font: EpubFont;
  paper: PaperColor;
  columnWidth: EpubColumnWidth;
}

export const EPUB_FONT_SCALE_MIN = 70;
export const EPUB_FONT_SCALE_MAX = 200;
const EPUB_FONT_SCALE_STEP = 10;

const KEYS = {
  flow: "notorium:epub-flow",
  pagesPerView: "notorium:epub-pages-per-view",
  fontScale: "notorium:epub-font-scale",
  font: "notorium:epub-font",
  paper: "notorium:epub-paper",
  columnWidth: "notorium:epub-column-width",
} as const;

const DEFAULTS: EpubViewSettings = {
  flow: "scrolled",
  pagesPerView: "2",
  fontScale: 100,
  font: "original",
  paper: "original",
  columnWidth: "medium",
};

function oneOf<T extends string>(
  choices: ReadonlyArray<T | { id: T }>,
  stored: string | null,
  fallback: T,
): T {
  for (const choice of choices) {
    const id = typeof choice === "string" ? choice : choice.id;
    if (id === stored) return id;
  }
  return fallback;
}

/**
 * @example stepFontScale(100, 1); // 110
 */
export function stepFontScale(scale: number, direction: 1 | -1): number {
  const next = scale + direction * EPUB_FONT_SCALE_STEP;
  return Math.min(EPUB_FONT_SCALE_MAX, Math.max(EPUB_FONT_SCALE_MIN, next));
}

function readSettings(): EpubViewSettings {
  const scale = Number(readDeviceSetting(KEYS.fontScale));
  const paper = readDeviceSetting(KEYS.paper);
  return {
    flow: oneOf(EPUB_FLOWS, readDeviceSetting(KEYS.flow), DEFAULTS.flow),
    pagesPerView: oneOf(
      EPUB_PAGES_PER_VIEW,
      readDeviceSetting(KEYS.pagesPerView),
      DEFAULTS.pagesPerView,
    ),
    fontScale:
      Number.isInteger(scale) &&
      scale >= EPUB_FONT_SCALE_MIN &&
      scale <= EPUB_FONT_SCALE_MAX
        ? scale
        : DEFAULTS.fontScale,
    font: oneOf(EPUB_FONTS, readDeviceSetting(KEYS.font), DEFAULTS.font),
    paper: isPaperColor(paper) ? paper : DEFAULTS.paper,
    columnWidth: oneOf(
      EPUB_COLUMN_WIDTHS,
      readDeviceSetting(KEYS.columnWidth),
      DEFAULTS.columnWidth,
    ),
  };
}

/**
 * How EPUBs are shown, remembered on this device across books like the PDF
 * reader's settings. The reader only renders in the browser, so storage is
 * read directly.
 *
 * @example
 * const [settings, changeSettings] = useEpubViewMemory();
 * changeSettings({ flow: "paginated" });
 */
export function useEpubViewMemory(): [
  EpubViewSettings,
  (change: Partial<EpubViewSettings>) => void,
] {
  const [settings, setSettings] = useState(readSettings);

  function changeSettings(change: Partial<EpubViewSettings>) {
    const next = { ...settings, ...change };
    setSettings(next);
    for (const key of Object.keys(change) as (keyof EpubViewSettings)[]) {
      writeDeviceSetting(KEYS[key], String(next[key]));
    }
  }

  return [settings, changeSettings];
}
