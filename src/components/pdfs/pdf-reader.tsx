"use client";

import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import {
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Document, pdfjs } from "react-pdf";
import { savePdfReadingPage } from "@/app/actions/pdfs";
import { type OpenedPdf, openPdfAt } from "@/components/pdfs/pdf-opening";
import {
  PDF_PAGE_GAP_PX,
  renderWindowPages,
} from "@/components/pdfs/pdf-page-layout";
import { PdfPageSlot } from "@/components/pdfs/pdf-page-slot";
import { PdfReaderToolbar } from "@/components/pdfs/pdf-reader-toolbar";
import { PdfSelectionActions } from "@/components/pdfs/pdf-selection-actions";
import { PdfTableOfContents } from "@/components/pdfs/pdf-table-of-contents";
import { usePdfGestureZoom } from "@/components/pdfs/use-pdf-gesture-zoom";
import { usePdfPageGeometry } from "@/components/pdfs/use-pdf-page-geometry";
import { usePdfPageTint } from "@/components/pdfs/use-pdf-page-tint";
import { usePdfReadingChrome } from "@/components/pdfs/use-pdf-reading-chrome";
import { usePdfReadingProgress } from "@/components/pdfs/use-pdf-reading-progress";
import {
  type PdfScrollLayout,
  usePdfScrollLayout,
} from "@/components/pdfs/use-pdf-scroll-layout";
import { usePdfStudyContext } from "@/components/pdfs/use-pdf-study-context";
import {
  usePdfTrimMemory,
  usePdfZoomMemory,
} from "@/components/pdfs/use-pdf-view-memory";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// react-pdf requires the worker to be configured in the module that renders
// <Document>, or its default can overwrite this value.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

// Load only the byte ranges of the pages being viewed: no background prefetch
// of the whole file and no streaming of it on the first request.
const PDF_LOAD_OPTIONS = {
  disableAutoFetch: true,
  disableStream: true,
  rangeChunkSize: 512 * 1024,
};

interface PdfReaderProps {
  pdfId: string;
  title: string;
  folderPath: string;
  fileUrl: string;
  initialPage: number;
  /** Zen mode: the controls can leave on any screen, not only on phones. */
  immersive: boolean;
  /** Whether the reading controls are out of the way. */
  chromeHidden: boolean;
  onChromeHiddenChange: (hidden: boolean) => void;
}

/**
 * A continuous, vertically scrolling PDF reader that sizes pages
 * automatically by default, zooms with buttons, pinch, or Ctrl/⌘ + wheel, renders only
 * the pages near the viewport, remembers the page being read, and offers
 * the selected or visible text to the study assistant. On phones and in zen
 * mode it asks its host to hide the controls while the reader moves down the pages.
 *
 * @example
 * <PdfReader pdfId={pdf.id} title={pdf.title} folderPath={folderName} fileUrl={url} initialPage={pdf.lastPage} immersive={isZenMode} chromeHidden={hidden} onChromeHiddenChange={setHidden} />
 */
export function PdfReader({
  pdfId,
  title,
  folderPath,
  fileUrl,
  initialPage,
  immersive,
  chromeHidden,
  onChromeHiddenChange,
}: Readonly<PdfReaderProps>) {
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  const [failed, setFailed] = useState(false);
  const navigationRef = useRef<PdfScrollLayout>(null);

  if (failed) {
    return (
      <PdfLoadError
        onRetry={() => {
          setFailed(false);
          setLoadAttempt((attempt) => attempt + 1);
        }}
      />
    );
  }

  return (
    <Document
      key={loadAttempt}
      file={fileUrl}
      suspense={false}
      options={PDF_LOAD_OPTIONS}
      onLoadSuccess={async (document) =>
        setOpened(await openPdfAt(document, initialPage))
      }
      onLoadError={() => setFailed(true)}
      onItemClick={({ pageNumber }) =>
        navigationRef.current?.followPageLink(pageNumber)
      }
      externalLinkTarget="_blank"
      externalLinkRel="noopener noreferrer nofollow"
      loading={<PdfColumnSkeleton />}
      error={null}
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      {opened ? (
        <PdfPageColumn
          navigationRef={navigationRef}
          pdfId={pdfId}
          title={title}
          folderPath={folderPath}
          pdfDocument={opened.pdfDocument}
          pageCount={opened.pageCount}
          initialPage={opened.initialPage}
          basePage={opened.basePage}
          textCrop={opened.textCrop}
          immersive={immersive}
          chromeHidden={chromeHidden}
          onChromeHiddenChange={onChromeHiddenChange}
        />
      ) : (
        <PdfColumnSkeleton />
      )}
    </Document>
  );
}

interface PdfPageColumnProps extends OpenedPdf {
  navigationRef: RefObject<PdfScrollLayout | null>;
  pdfId: string;
  title: string;
  folderPath: string;
  immersive: boolean;
  chromeHidden: boolean;
  onChromeHiddenChange: (hidden: boolean) => void;
}

function PdfPageColumn({
  navigationRef,
  pdfId,
  title,
  folderPath,
  pdfDocument,
  pageCount,
  initialPage,
  basePage,
  textCrop,
  immersive,
  chromeHidden,
  onChromeHiddenChange,
}: Readonly<PdfPageColumnProps>) {
  const scrollRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = usePdfZoomMemory();
  const [contentsOpen, setContentsOpen] = useState(false);
  const contentsToggleRef = useRef<HTMLButtonElement>(null);
  const [trimMargins, setTrimMargins] = usePdfTrimMemory();
  const [pageTint, setPageTint] = usePdfPageTint();
  const {
    columnHeight,
    padding,
    narrow,
    trimmed,
    pageWidth,
    renderWidth,
    cropLeft,
    zoomRatio,
    slots,
    pageHeights,
    handlePageLoad,
  } = usePdfPageGeometry({
    scrollRef,
    zoom,
    trimMargins,
    pageCount,
    basePage,
    textCrop,
  });
  const layout = usePdfScrollLayout({ scrollRef, pageHeights, initialPage });
  useImperativeHandle(navigationRef, () => layout);
  const renderWindow = renderWindowPages(
    columnHeight,
    pageHeights[layout.currentPage - 1] ?? 0,
  );

  // Only the pages scroll, so the keys that scroll (arrows, Space, Page
  // Up/Down, Home, End) work only while the pages hold focus: on open, and
  // again once a jump from the page field leaves focus nowhere.
  const currentPage = layout.currentPage;
  useEffect(() => {
    if (currentPage > 0 && document.activeElement === document.body) {
      scrollRef.current?.focus({ preventScroll: true });
    }
  }, [currentPage]);

  usePdfGestureZoom({
    scrollRef,
    contentRef,
    zoom: zoomRatio,
    onZoomCommit: (ratio, focus) => {
      layout.holdPoint(focus);
      setZoom({ kind: "ratio", ratio });
    },
  });
  usePdfReadingChrome({
    scrollRef,
    // The contents tray is closed from the controls, so they stay with it.
    enabled: (narrow || immersive) && !contentsOpen,
    hidden: chromeHidden,
    onHiddenChange: onChromeHiddenChange,
  });
  usePdfReadingProgress({
    pdfId,
    page: layout.currentPage,
    pageCount,
    initialPage,
    save: savePdfReadingPage,
  });
  usePdfStudyContext({
    pdf: { id: pdfId, title },
    folderPath,
    pdfDocument,
    currentPage: layout.currentPage,
    pagesRef: contentRef,
  });

  return (
    <>
      <PdfReaderToolbar
        currentPage={layout.currentPage}
        pageCount={pageCount}
        zoom={zoom}
        zoomRatio={zoomRatio}
        onZoomChange={setZoom}
        onPageJump={layout.scrollToPage}
        canGoBack={layout.canGoBack}
        onGoBack={layout.goBack}
        contentsOpen={contentsOpen}
        contentsToggleRef={contentsToggleRef}
        onToggleContents={() => setContentsOpen((open) => !open)}
        trimMargins={trimmed}
        canTrimMargins={textCrop !== null}
        onTrimMarginsChange={setTrimMargins}
        pageTint={pageTint}
        onPageTintChange={setPageTint}
        hidden={chromeHidden ? chromeHideScope(immersive) : undefined}
      />
      <PdfSelectionActions pagesRef={contentRef} />
      <div className="flex min-h-0 flex-1 flex-col gap-2 sm:flex-row">
        {contentsOpen && (
          <aside
            aria-label="Table of contents"
            className="flex min-h-0 max-h-1/2 w-full shrink-0 px-2 sm:max-h-none sm:w-64 sm:max-w-1/2 sm:px-0"
          >
            <PdfTableOfContents
              pdfDocument={pdfDocument}
              onNavigate={(page) => navigationRef.current?.followPageLink(page)}
            />
          </aside>
        )}
        <section
          ref={scrollRef}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must take focus to scroll from the keyboard
          tabIndex={0}
          aria-label="PDF pages"
          className="min-h-0 min-w-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain bg-muted/40 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:rounded-md"
        >
          <div
            ref={contentRef}
            data-pdf-page-tint={pageTint}
            className="flex w-fit min-w-full flex-col items-center"
            style={{ gap: PDF_PAGE_GAP_PX, padding }}
          >
            {slots.map((slot, index) => {
              const pageNumber = index + 1;
              return (
                <PdfPageSlot
                  key={`page-${pageNumber}`}
                  pageNumber={pageNumber}
                  width={pageWidth}
                  renderWidth={renderWidth}
                  cropLeft={cropLeft}
                  cropTop={slot.cropTop}
                  height={slot.height}
                  renderHeight={slot.fullHeight}
                  rendered={
                    Math.abs(pageNumber - layout.currentPage) <= renderWindow
                  }
                  onLoad={handlePageLoad}
                />
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}

function chromeHideScope(immersive: boolean) {
  return immersive ? "everywhere" : "phones";
}

function PdfColumnSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <Skeleton className="order-last h-14 w-full rounded-md sm:order-first sm:h-9" />
      <Skeleton className="min-h-0 flex-1 rounded-md" />
    </div>
  );
}

function PdfLoadError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div
      role="alert"
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground"
    >
      Couldn't load this PDF.
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
