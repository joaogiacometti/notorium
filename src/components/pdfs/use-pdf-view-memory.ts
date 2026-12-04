"use client";

import { useState } from "react";
import {
  clampPdfZoom,
  PDF_FIT_AUTO,
  type PdfZoom,
} from "@/components/pdfs/pdf-page-layout";

const ZOOM_KEY = "notorium:pdf-zoom";
const TRIM_KEY = "notorium:pdf-trim-margins";
const TINT_KEY = "notorium:pdf-page-tint";
const FIT_MODES = ["auto", "page", "width"] as const;
const PDF_PAGE_TINTS = ["original", "sepia", "dark"] as const;
export type PdfPageTint = (typeof PDF_PAGE_TINTS)[number];

// Storage can be unavailable (private browsing, blocked site data); the
// setting then works for the open reader only.
function readStored(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // Kept for this reader only.
  }
}

function parseStoredZoom(stored: string | null): PdfZoom {
  const fit = FIT_MODES.find((mode) => mode === stored);
  if (fit) return { kind: "fit", mode: fit };
  const ratio = Number.parseFloat(stored ?? "");
  return Number.isFinite(ratio)
    ? { kind: "ratio", ratio: clampPdfZoom(ratio) }
    : PDF_FIT_AUTO;
}

function isPdfPageTint(value: unknown): value is PdfPageTint {
  return PDF_PAGE_TINTS.some((tint) => tint === value);
}

function readStoredTint(): PdfPageTint {
  const stored = readStored(TINT_KEY);
  return isPdfPageTint(stored) ? stored : "original";
}

function readStoredTrim(): boolean | null {
  const stored = readStored(TRIM_KEY);
  if (stored === "on") return true;
  return stored === "off" ? false : null;
}

/**
 * The zoom PDFs open at, remembered on this device across PDFs like the page
 * color. The reader only renders in the browser, so storage is read directly.
 *
 * @example
 * const [zoom, setZoom] = usePdfZoomMemory();
 */
export function usePdfZoomMemory(): [PdfZoom, (zoom: PdfZoom) => void] {
  const [zoom, setZoom] = useState(() => parseStoredZoom(readStored(ZOOM_KEY)));

  function changeZoom(next: PdfZoom) {
    setZoom(next);
    writeStored(ZOOM_KEY, next.kind === "fit" ? next.mode : String(next.ratio));
  }

  return [zoom, changeZoom];
}

/**
 * Whether page margins are trimmed, remembered on this device. Null until
 * the reader chooses: phones then trim and wider screens do not.
 *
 * @example
 * const [trimMargins, setTrimMargins] = usePdfTrimMemory();
 */
export function usePdfTrimMemory(): [boolean | null, (trim: boolean) => void] {
  const [trim, setTrim] = useState(readStoredTrim);

  function changeTrim(next: boolean) {
    setTrim(next);
    writeStored(TRIM_KEY, next ? "on" : "off");
  }

  return [trim, changeTrim];
}

/**
 * The paper color PDF pages are shown on, remembered on this device across
 * PDFs. Unknown values are ignored.
 *
 * @example
 * const [pageTint, setPageTint] = usePdfPageTint();
 */
export function usePdfPageTint(): [PdfPageTint, (tint: string) => void] {
  const [tint, setTint] = useState(readStoredTint);

  function changeTint(next: string) {
    if (!isPdfPageTint(next)) return;
    setTint(next);
    writeStored(TINT_KEY, next);
  }

  return [tint, changeTint];
}
