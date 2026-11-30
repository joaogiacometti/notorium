"use client";

import { type RefObject, useEffect, useState } from "react";
import type { PageCallback } from "react-pdf/dist/shared/types.js";
import type { OpenedPdf } from "@/components/pdfs/pdf-opening";
import {
  actualSizeRatio,
  buildPageSlots,
  cropPageSize,
  PDF_NARROW_COLUMN_PX,
  PDF_NO_CROP,
  type PdfCrop,
  type PdfRows,
  type PdfZoom,
  readerColumnPadding,
  resolvePageWidth,
} from "@/components/pdfs/pdf-page-layout";
import { measurePdfPageRows } from "@/components/pdfs/pdf-text-crop";

const NO_PAGE_ROWS: ReadonlyMap<number, PdfRows> = new Map();

interface UsePdfPageGeometryOptions
  extends Pick<OpenedPdf, "pageCount" | "basePage" | "textCrop"> {
  scrollRef: RefObject<HTMLElement | null>;
  zoom: PdfZoom;
  /** Null follows the screen: phones trim margins, wider screens do not. */
  trimMargins: boolean | null;
}

/**
 * Sizes the reader column's pages from the column size, zoom, and margin
 * trimming, and refines each slot as its page loads with its own shape and
 * text rows.
 *
 * @example
 * const geometry = usePdfPageGeometry({ scrollRef, zoom, trimMargins, pageCount, basePage, textCrop });
 * geometry.slots.map((slot) => slot.height);
 */
export function usePdfPageGeometry({
  scrollRef,
  zoom,
  trimMargins,
  pageCount,
  basePage,
  textCrop,
}: UsePdfPageGeometryOptions) {
  const [pageAspects, setPageAspects] = useState<ReadonlyMap<number, number>>(
    () => new Map(),
  );
  // Rows of loaded pages whose own text reaches outside the shared crop.
  const [pageRows, setPageRows] = useState<ReadonlyMap<number, PdfRows>>(
    () => new Map(),
  );
  const column = useElementSize(scrollRef);
  const baseAspect = basePage.height / basePage.width;
  const padding = readerColumnPadding(column.width);
  const narrow = column.width < PDF_NARROW_COLUMN_PX;
  const trimmed = textCrop !== null && (trimMargins ?? narrow);
  const crop: PdfCrop = trimmed ? textCrop.crop : PDF_NO_CROP;
  const visiblePage = cropPageSize(basePage, crop);
  // The slot shows the visible part; the page renders wider behind it.
  const pageWidth = resolvePageWidth(
    zoom,
    { columnWidth: column.width, columnHeight: column.height, padding },
    visiblePage,
  );
  const renderWidth = pageWidth / crop.width;
  // A chosen ratio is exact; the floored pixel width can read just below it,
  // which would make zoom in step back to the same 25% value.
  const zoomRatio =
    zoom.kind === "ratio"
      ? zoom.ratio
      : actualSizeRatio(pageWidth, visiblePage);
  const slots = buildPageSlots(renderWidth, pageCount, {
    baseAspect,
    aspects: pageAspects,
    baseRows: crop,
    rows: trimmed ? pageRows : NO_PAGE_ROWS,
  });

  // Most PDFs repeat one page shape, so a page matching the assumed shape
  // must not trigger a column-wide re-layout when it loads.
  function recordPageAspect(pageNumber: number, aspect: number) {
    if ((pageAspects.get(pageNumber) ?? baseAspect) === aspect) return;
    setPageAspects((current) => new Map(current).set(pageNumber, aspect));
  }

  // Likewise, only a page whose text leaves the shared rows changes the layout.
  // Measuring is an enhancement: a page that fails keeps the shared rows.
  async function recordPageRows(pageNumber: number, page: PageCallback) {
    if (!textCrop) return;
    const shared = textCrop.crop;
    const rows = await measurePdfPageRows(page, textCrop).catch(() => null);
    if (!rows) return;
    setPageRows((current) => {
      const assumed = current.get(pageNumber) ?? shared;
      return assumed.top === rows.top && assumed.height === rows.height
        ? current
        : new Map(current).set(pageNumber, rows);
    });
  }

  function handlePageLoad(pageNumber: number, page: PageCallback) {
    recordPageAspect(pageNumber, page.originalHeight / page.originalWidth);
    void recordPageRows(pageNumber, page);
  }

  return {
    columnHeight: column.height,
    padding,
    narrow,
    trimmed,
    pageWidth,
    renderWidth,
    /** How far each page shifts left so its trimmed margin sits outside the slot. */
    cropLeft: crop.left * renderWidth,
    zoomRatio,
    slots,
    pageHeights: slots.map((slot) => slot.height),
    handlePageLoad,
  };
}

function useElementSize(ref: RefObject<HTMLElement | null>): {
  width: number;
  height: number;
} {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
