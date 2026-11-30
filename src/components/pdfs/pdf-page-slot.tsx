"use client";

import { Page } from "react-pdf";
import type { PageCallback } from "react-pdf/dist/shared/types.js";
import { pageRenderPixelRatio } from "@/components/pdfs/pdf-page-layout";

interface PdfPageSlotProps {
  pageNumber: number;
  /** The visible slot width; the page renders at `renderWidth` behind it. */
  width: number;
  renderWidth: number;
  /** How far the page shifts so its trimmed margins sit outside the slot. */
  cropLeft: number;
  cropTop: number;
  /** The visible slot height; the page renders at `renderHeight` behind it. */
  height: number;
  renderHeight: number;
  rendered: boolean;
  onLoad: (pageNumber: number, page: PageCallback) => void;
}

/**
 * One page of the reader column. A fixed-size slot keeps the scroll height
 * stable whether or not the page is rendered, so only pages near the viewport
 * hold canvases.
 *
 * @example
 * <PdfPageSlot pageNumber={3} width={600} renderWidth={720} cropLeft={60} cropTop={0} height={800} renderHeight={960} rendered onLoad={handlePageLoad} />
 */
export function PdfPageSlot({
  pageNumber,
  width,
  renderWidth,
  cropLeft,
  cropTop,
  height,
  renderHeight,
  rendered,
  onLoad,
}: Readonly<PdfPageSlotProps>) {
  const placeholder = <PdfPagePlaceholder pageNumber={pageNumber} />;
  return (
    <div
      data-page-number={pageNumber}
      className="relative shrink-0 overflow-hidden rounded-sm"
      style={{ width, height }}
    >
      {rendered ? (
        <div
          style={{
            width: renderWidth,
            height: renderHeight,
            marginLeft: -cropLeft,
            marginTop: -cropTop,
          }}
        >
          <Page
            pageNumber={pageNumber}
            width={renderWidth}
            // react-pdf suspends by default; a page suspending would hide the
            // whole column through the dynamic-import boundary, which collapses
            // it and resets the scroll position to the top.
            suspense={false}
            className="size-full"
            devicePixelRatio={pageRenderPixelRatio(
              renderWidth,
              renderHeight,
              window.devicePixelRatio,
            )}
            renderAnnotationLayer
            loading={placeholder}
            onLoadSuccess={(page) => onLoad(pageNumber, page)}
          />
        </div>
      ) : (
        placeholder
      )}
    </div>
  );
}

function PdfPagePlaceholder({ pageNumber }: Readonly<{ pageNumber: number }>) {
  return (
    <div
      data-pdf-page-placeholder
      className="absolute inset-0 flex items-center justify-center text-sm tabular-nums"
    >
      {pageNumber}
    </div>
  );
}
