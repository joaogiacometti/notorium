"use client";

import { useState } from "react";
import {
  clampPdfZoom,
  PDF_FIT_AUTO,
  type PdfZoom,
} from "@/components/pdfs/pdf-page-layout";
import {
  readDeviceSetting,
  writeDeviceSetting,
} from "@/components/reader/device-setting";
import {
  isPaperColor,
  type PaperColor,
} from "@/components/reader/paper-colors";

const ZOOM_KEY = "notorium:pdf-zoom";
const TRIM_KEY = "notorium:pdf-trim-margins";
const TINT_KEY = "notorium:pdf-page-tint";
const FIT_MODES = ["auto", "page", "width"] as const;

function parseStoredZoom(stored: string | null): PdfZoom {
  const fit = FIT_MODES.find((mode) => mode === stored);
  if (fit) return { kind: "fit", mode: fit };
  const ratio = Number.parseFloat(stored ?? "");
  return Number.isFinite(ratio)
    ? { kind: "ratio", ratio: clampPdfZoom(ratio) }
    : PDF_FIT_AUTO;
}

function readStoredTint(): PaperColor {
  const stored = readDeviceSetting(TINT_KEY);
  return isPaperColor(stored) ? stored : "original";
}

function readStoredTrim(): boolean | null {
  const stored = readDeviceSetting(TRIM_KEY);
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
  const [zoom, setZoom] = useState(() =>
    parseStoredZoom(readDeviceSetting(ZOOM_KEY)),
  );

  function changeZoom(next: PdfZoom) {
    setZoom(next);
    writeDeviceSetting(
      ZOOM_KEY,
      next.kind === "fit" ? next.mode : String(next.ratio),
    );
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
    writeDeviceSetting(TRIM_KEY, next ? "on" : "off");
  }

  return [trim, changeTrim];
}

/**
 * The paper color PDF pages are shown on, remembered on this device across
 * PDFs.
 *
 * @example
 * const [pageTint, setPageTint] = usePdfPageTint();
 */
export function usePdfPageTint(): [PaperColor, (tint: PaperColor) => void] {
  const [tint, setTint] = useState(readStoredTint);

  function changeTint(next: PaperColor) {
    setTint(next);
    writeDeviceSetting(TINT_KEY, next);
  }

  return [tint, changeTint];
}
