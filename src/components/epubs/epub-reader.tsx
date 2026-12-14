"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveFileReadingLocation } from "@/app/actions/files";
import {
  describeEpubPosition,
  type EpubJumpTarget,
  progressOf,
} from "@/components/epubs/epub-position";
import { EpubReaderToolbar } from "@/components/epubs/epub-reader-toolbar";
import { useEpubOutsidePresses } from "@/components/epubs/use-epub-outside-presses";
import { useEpubPageKeys } from "@/components/epubs/use-epub-page-keys";
import { useEpubSelection } from "@/components/epubs/use-epub-selection";
import { useEpubStudyContext } from "@/components/epubs/use-epub-study-context";
import { useEpubViewMemory } from "@/components/epubs/use-epub-view-memory";
import {
  applyEpubMargin,
  applyEpubSettings,
  readPrintPages,
  useFoliateView,
} from "@/components/epubs/use-foliate-view";
import {
  type ContentsEntry,
  ContentsNote,
  ContentsPanel,
  ContentsTree,
  useDismissContents,
} from "@/components/reader/contents-tree";
import {
  chromeInsetPadding,
  clearReadingHeight,
  ReaderToolbar,
  SCREEN_TURN_OVERLAP_PX,
  useReadingChromeGestures,
} from "@/components/reader/reader-chrome";
import type { ReaderSurfaceProps } from "@/components/reader/reader-detail";
import { ReaderLoadError } from "@/components/reader/reader-load-error";
import { SelectionActionBar } from "@/components/reader/selection-action-bar";
import { usePageTurnInput } from "@/components/reader/use-page-turn-input";
import { useReadingPositionSave } from "@/components/reader/use-reading-position-save";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Foliate's own margin around reflowable text, in CSS pixels.
const MIN_TEXT_MARGIN_PX = 48;

interface EpubReaderProps extends ReaderSurfaceProps {
  fileId: string;
  title: string;
  folderPath: string;
  initialLocation: string | null;
  initialProgress: number | null;
}

/**
 * Reads an EPUB with foliate-js: scrolled or paged, at the reader's text
 * size, font, paper, and column width. It remembers where the reader is,
 * offers the selected or visible text to the study assistant, and keeps the
 * text clear of the page's floating controls.
 *
 * @example
 * <EpubReader fileId={id} title={title} folderPath={folder} fileUrl={url} initialLocation={cfi} initialProgress={0.3} chrome={chrome} />
 */
export function EpubReader({
  fileId,
  title,
  folderPath,
  fileUrl,
  initialLocation,
  initialProgress,
  chrome,
}: Readonly<EpubReaderProps>) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [settings, changeSettings] = useEpubViewMemory();
  const { open, location, docs, canGoBack, pageEdges } = useFoliateView({
    hostRef,
    fileUrl,
    attempt,
    initialLocation,
    initialProgress,
    settings,
  });
  const view = open.status === "ready" ? open.view : null;
  const book = open.status === "ready" ? open.book : null;
  const fixedLayout = view?.isFixedLayout ?? false;
  // Text scrolls under the floating controls but starts and ends clear of
  // them. The margin only changes when they start or stop floating.
  const margin = Math.max(
    MIN_TEXT_MARGIN_PX,
    chrome.insets.top,
    chrome.insets.bottom,
  );

  useEffect(() => {
    if (view && hostRef.current)
      applyEpubSettings(view, hostRef.current, settings);
  }, [view, settings]);

  useEffect(() => {
    if (view) applyEpubMargin(view, margin);
  }, [view, margin]);

  const progress = location ? progressOf(location) : null;
  const selection = useEpubSelection(docs, view);
  useEpubStudyContext({
    book: { id: fileId, title },
    folderPath,
    location,
    keptSelection: selection.kept,
    clearSelection: selection.clearKept,
  });
  useReadingPositionSave({
    fileId,
    position:
      location && progress !== null
        ? { location: location.cfi, progress }
        : null,
    keyOf: (at) => at.location,
    initialKey: null,
    save: (id, at) => saveFileReadingLocation({ id, ...at }),
  });
  const paged = settings.flow === "paginated" || fixedLayout;
  // Scrolled text steps by chapter; paged text by page, up to the book's ends.
  const section = location?.section;
  const firstChapter = section ? section.current <= 0 : false;
  const lastChapter = section ? section.current >= section.total - 1 : false;
  const edges = paged ? pageEdges : null;
  const atStart = edges?.atStart ?? firstChapter;
  const atEnd = edges?.atEnd ?? lastChapter;
  useEpubPageKeys(view, docs, paged, step);
  useEpubOutsidePresses(docs);
  usePageTurnInput({
    area: view,
    frames: docs,
    rtl: view?.book.dir === "rtl",
    onTurn: turn,
  });
  useReadingChromeGestures({
    chrome,
    surface: view,
    frames: docs,
    paused: contentsOpen,
  });

  const printPages = book ? readPrintPages(book) : [];
  const position = location ? describeEpubPosition(location, printPages) : null;

  function jump(target: EpubJumpTarget) {
    if (!view) return;
    follow(
      "href" in target
        ? view.goTo(target.href)
        : view.goToFraction(target.fraction),
    );
  }

  function step(direction: 1 | -1) {
    if (!view) return;
    if (paged) {
      follow(direction === 1 ? view.next() : view.prev());
      return;
    }
    const current = location?.section?.current ?? 0;
    const next = current + direction;
    // Through the renderer: the view's goTo would leave a way back, which
    // only jumps (links, contents, a typed page) should.
    if (next >= 0 && next < view.book.sections.length)
      follow(view.renderer.goTo({ index: next }));
  }

  // Taps and volume keys step a page when paged; scrolled text moves a
  // screenful instead of a chapter, so it reads on the same way.
  function turn(direction: 1 | -1) {
    const renderer = view?.renderer;
    if (paged || !view || !renderer?.size) {
      step(direction);
      return;
    }
    // Vertical text scrolls sideways, clear of the bars above and below.
    const screen =
      (renderer.sideProp === "height"
        ? clearReadingHeight(renderer.size, chrome)
        : renderer.size) - SCREEN_TURN_OVERLAP_PX;
    const distance = screen > 0 ? screen : undefined;
    follow(direction === 1 ? view.next(distance) : view.prev(distance));
  }

  const failed = open.status === "failed" ? open.reason : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <ReaderToolbar chrome={chrome}>
        {view ? (
          <EpubReaderToolbar
            position={position}
            printPages={printPages}
            chapter={location?.tocItem?.label?.trim() || null}
            onJump={jump}
            stepUnit={paged ? "page" : "chapter"}
            onPrevious={() => step(-1)}
            onNext={() => step(1)}
            canGoPrevious={!atStart}
            canGoNext={!atEnd}
            canGoBack={canGoBack}
            onGoBack={() => view.history.back()}
            contentsOpen={contentsOpen}
            onToggleContents={() => setContentsOpen((isOpen) => !isOpen)}
            settings={settings}
            onSettingsChange={changeSettings}
            fixedLayout={fixedLayout}
          />
        ) : failed ? null : (
          <Skeleton className="h-14 w-full shrink-0 rounded-md sm:h-9" />
        )}
      </ReaderToolbar>
      {selection.settled ? (
        <SelectionActionBar
          key={JSON.stringify([
            selection.settled.text,
            selection.settled.context,
          ])}
          selection={selection.settled}
          onDismiss={selection.dismiss}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 gap-2">
        {book && view ? (
          <ContentsPanel
            id="epub-table-of-contents"
            title={title}
            open={contentsOpen}
            onOpenChange={setContentsOpen}
            chrome={chrome}
          >
            <EpubTableOfContents
              book={book}
              current={location?.tocItem?.href ?? null}
              onNavigate={(href) => follow(view.goTo(href))}
            />
          </ContentsPanel>
        ) : null}
        <section
          aria-label="Book"
          aria-busy={open.status === "loading"}
          className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-muted/40 sm:rounded-md"
        >
          <div
            ref={hostRef}
            className={cn("size-full", failed && "hidden")}
            // Fixed-layout pages fit the space left between the controls.
            style={fixedLayout ? chromeInsetPadding(chrome) : undefined}
          />
          {open.status === "loading" ? (
            <Skeleton className="absolute inset-0 rounded-none" />
          ) : null}
          {failed ? (
            <ReaderLoadError
              chrome={chrome}
              message={
                failed === "drm"
                  ? "This book is protected by DRM and can't be opened here."
                  : "Couldn't load this book."
              }
              onRetry={
                failed === "drm"
                  ? undefined
                  : () => setAttempt((value) => value + 1)
              }
              className="absolute inset-0"
            />
          ) : null}
        </section>
      </div>
    </div>
  );
}

function EpubTableOfContents({
  book,
  current,
  onNavigate,
}: Readonly<{
  book: FoliateBook;
  current: string | null;
  onNavigate: (href: string) => Promise<void>;
}>) {
  const [pending, setPending] = useState<string | null>(null);
  const dismiss = useDismissContents();
  const entries = toContentsEntries(book.toc ?? []);
  if (entries.length === 0)
    return <ContentsNote>This book has no table of contents.</ContentsNote>;
  return (
    <ContentsTree
      items={entries}
      pendingTarget={pending}
      currentTarget={current}
      onSelect={(href) => {
        setPending(href);
        dismiss();
        void onNavigate(href).finally(() => setPending(null));
      }}
    />
  );
}

// A link or entry pointing at a part the book doesn't have.
function follow(navigation: Promise<unknown>): Promise<void> {
  return navigation.then(
    () => {},
    () => {
      toast.error("Couldn't open that part of the book.");
    },
  );
}

function toContentsEntries(items: FoliateTocItem[]): ContentsEntry<string>[] {
  return items.map((item) => ({
    title: item.label.trim() || "Untitled section",
    target: item.href || null,
    items: toContentsEntries(item.subitems ?? []),
    expanded: true,
  }));
}
