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
import { saveFileReadingPage } from "@/app/actions/files";
import { type OpenedPdf, openPdfAt } from "@/components/pdfs/pdf-opening";
import {
  PDF_PAGE_GAP_PX,
  renderWindowPages,
} from "@/components/pdfs/pdf-page-layout";
import { PdfPageSlot } from "@/components/pdfs/pdf-page-slot";
import { PdfReaderToolbar } from "@/components/pdfs/pdf-reader-toolbar";
import { PdfSelectionActions } from "@/components/pdfs/pdf-selection-actions";
import { PdfTableOfContents } from "@/components/pdfs/pdf-table-of-contents";
import { PDF_WORKER_SRC } from "@/components/pdfs/pdf-worker";
import { usePdfGestureZoom } from "@/components/pdfs/use-pdf-gesture-zoom";
import { usePdfPageGeometry } from "@/components/pdfs/use-pdf-page-geometry";
import {
  type PdfScrollLayout,
  usePdfScrollLayout,
} from "@/components/pdfs/use-pdf-scroll-layout";
import { usePdfStudyContext } from "@/components/pdfs/use-pdf-study-context";
import {
  usePdfPageTint,
  usePdfTrimMemory,
  usePdfZoomMemory,
} from "@/components/pdfs/use-pdf-view-memory";
import { ContentsPanel } from "@/components/reader/contents-tree";
import {
  type ReaderChrome,
  ReaderToolbar,
  useReadingChromeGestures,
} from "@/components/reader/reader-chrome";
import type { ReaderSurfaceProps } from "@/components/reader/reader-detail";
import { ReaderLoadError } from "@/components/reader/reader-load-error";
import { usePageTurnTaps } from "@/components/reader/use-page-turn-taps";
import { useReadingPositionSave } from "@/components/reader/use-reading-position-save";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchReadingFile } from "@/lib/read-api/reading-file";

// react-pdf requires the worker to be configured in the module that renders
// <Document>, or its default can overwrite this value.
pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

interface PdfReaderProps extends ReaderSurfaceProps {
  pdfId: string;
  title: string;
  folderPath: string;
  initialPage: number;
}

/**
 * A continuous, vertically scrolling PDF reader that sizes pages
 * automatically by default, zooms with buttons, pinch, or Ctrl/⌘ + wheel, renders only
 * the pages near the viewport, remembers the page being read, and offers
 * the selected or visible text to the study assistant. Floating page controls
 * leave while the reader moves down the pages.
 *
 * @example
 * <PdfReader pdfId={pdf.id} title={pdf.title} folderPath={folderName} fileUrl={url} initialPage={pdf.lastPage} chrome={chrome} />
 */
export function PdfReader(props: Readonly<PdfReaderProps>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <PdfAttempt
      key={`${props.pdfId}:${attempt}`}
      {...props}
      attempt={attempt}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}

function PdfAttempt({
  attempt,
  retry,
  pdfId,
  title,
  folderPath,
  fileUrl,
  initialPage,
  chrome,
}: Readonly<PdfReaderProps & { attempt: number; retry: () => void }>) {
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  const [failed, setFailed] = useState(false);
  const [source, setSource] = useState<ArrayBuffer | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void fetchReadingFile(fileUrl, attempt, signal)
      .then((response) => response.arrayBuffer())
      .then((bytes) => {
        if (!signal.aborted) setSource(bytes);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [fileUrl, attempt]);
  const navigationRef = useRef<PdfScrollLayout>(null);

  if (failed) {
    return (
      <ReaderLoadError
        chrome={chrome}
        message="Couldn't load this PDF."
        onRetry={retry}
        className="flex-1 rounded-md"
      />
    );
  }

  if (!source) return <PdfColumnSkeleton chrome={chrome} />;

  return (
    <Document
      file={source}
      suspense={false}
      onLoadSuccess={async (document) =>
        setOpened(await openPdfAt(document, initialPage))
      }
      onLoadError={() => setFailed(true)}
      onItemClick={({ pageNumber }) =>
        navigationRef.current?.followPageLink(pageNumber)
      }
      externalLinkTarget="_blank"
      externalLinkRel="noopener noreferrer nofollow"
      loading={<PdfColumnSkeleton chrome={chrome} />}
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
          chrome={chrome}
        />
      ) : (
        <PdfColumnSkeleton chrome={chrome} />
      )}
    </Document>
  );
}

interface PdfPageColumnProps extends OpenedPdf {
  navigationRef: RefObject<PdfScrollLayout | null>;
  pdfId: string;
  title: string;
  folderPath: string;
  chrome: ReaderChrome;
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
  chrome,
}: Readonly<PdfPageColumnProps>) {
  const scrollRef = useRef<HTMLElement>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = usePdfZoomMemory();
  const [contentsOpen, setContentsOpen] = useState(false);
  const [trimMargins, setTrimMargins] = usePdfTrimMemory();
  const [pageTint, setPageTint] = usePdfPageTint();
  const {
    columnHeight,
    padding,
    trimmed,
    pageWidth,
    renderWidth,
    cropLeft,
    zoomRatio,
    slots,
    pageHeights,
    handlePageLoad,
  } = usePdfPageGeometry({
    scroller,
    zoom,
    trimMargins,
    pageCount,
    basePage,
    textCrop,
    insets: chrome.insets,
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
  // The contents tray is closed from the controls, so they stay with it.
  useReadingChromeGestures({
    chrome,
    surface: scroller,
    paused: contentsOpen,
  });
  usePageTurnTaps({
    area: scroller,
    onTurn: (direction) => layout.turnScreen(direction, { padding, chrome }),
  });
  useReadingPositionSave({
    fileId: pdfId,
    position: { page: layout.currentPage, pageCount },
    keyOf: (at) => String(at.page),
    initialKey: String(initialPage),
    save: (id, at) => saveFileReadingPage({ id, ...at }),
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
      <ReaderToolbar chrome={chrome}>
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
          onToggleContents={() => setContentsOpen((open) => !open)}
          trimMargins={trimmed}
          canTrimMargins={textCrop !== null}
          onTrimMarginsChange={setTrimMargins}
          pageTint={pageTint}
          onPageTintChange={setPageTint}
        />
      </ReaderToolbar>
      <PdfSelectionActions pagesRef={contentRef} />
      <div className="flex min-h-0 flex-1 gap-2">
        <ContentsPanel
          id="pdf-table-of-contents"
          title={title}
          open={contentsOpen}
          onOpenChange={setContentsOpen}
          chrome={chrome}
        >
          <PdfTableOfContents
            pdfDocument={pdfDocument}
            onNavigate={(page) => navigationRef.current?.followPageLink(page)}
          />
        </ContentsPanel>
        <section
          ref={(element) => {
            scrollRef.current = element;
            setScroller(element);
          }}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must take focus to scroll from the keyboard
          tabIndex={0}
          aria-label="PDF pages"
          className="min-h-0 min-w-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain bg-muted/40 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:rounded-md"
        >
          <div
            ref={contentRef}
            data-pdf-page-tint={pageTint}
            className="flex w-fit min-w-full flex-col items-center"
            // Pages start clear of the floating controls and scroll under them.
            style={{
              gap: PDF_PAGE_GAP_PX,
              padding,
              paddingTop: padding + chrome.insets.top,
              paddingBottom: padding + chrome.insets.bottom,
            }}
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

function PdfColumnSkeleton({ chrome }: Readonly<{ chrome: ReaderChrome }>) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <ReaderToolbar chrome={chrome}>
        <Skeleton className="h-14 w-full shrink-0 rounded-md sm:h-9" />
      </ReaderToolbar>
      <Skeleton className="min-h-0 flex-1 rounded-md" />
    </div>
  );
}
