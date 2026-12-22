"use client";

import {
  type RefObject,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { EpubDrmError } from "@/components/epubs/epub-archive";
import { openEpubBook } from "@/components/epubs/epub-book";
import {
  buildBookStyles,
  EPUB_COLUMN_WIDTH_PX,
  readPaperInk,
} from "@/components/epubs/epub-book-styles";
import type { EpubPrintPage } from "@/components/epubs/epub-position";
import type { EpubViewSettings } from "@/components/epubs/use-epub-view-memory";

import { fetchReadingFile } from "@/lib/read-api/reading-file";

type FoliateViewStatus =
  | { status: "loading" }
  | { status: "failed"; reason: "drm" | "unreadable" }
  | { status: "ready"; view: FoliateView; book: FoliateBook };

interface FoliateViewState {
  open: FoliateViewStatus;
  /** Null until the book shows its first location. */
  location: FoliateLocation | null;
  /** Where the reader last went by turning, scrolling, or jumping, if they did. */
  movedTo: FoliateLocation | null;
  /** The chapter documents on screen, inside the book's frames. */
  docs: readonly Document[];
  canGoBack: boolean;
  /** Whether paged text is on its first or last page; fixed layouts don't say. */
  pageEdges: { atStart?: boolean; atEnd?: boolean } | null;
}

interface UseFoliateViewOptions {
  hostRef: RefObject<HTMLElement | null>;
  fileUrl: string;
  /** Bumped to try loading again after a failure. */
  attempt: number;
  initialLocation: string | null;
  initialProgress: number | null;
  settings: EpubViewSettings;
}

const NO_DOCS: readonly Document[] = [];
const INITIAL_STATE: FoliateViewState = {
  open: { status: "loading" },
  location: null,
  movedTo: null,
  docs: NO_DOCS,
  canGoBack: false,
  pageEdges: null,
};
// The styles each view shows, so an unchanged setting doesn't restyle it.
const appliedStyles = new WeakMap<FoliateView, string>();

// A detached or still-loading iframe has a null contentDocument; calling
// foliate's `render()` then throws `this.document is null`.
function hasLiveDocument(view: FoliateView): boolean {
  return view.renderer.getContents().some(({ doc }) => Boolean(doc));
}

function closeFoliateView(view: FoliateView): void {
  // Reflowable paginators throw inside `destroy()` if closed before a chapter
  // loads; fixed-layout renderers don't have a section view to guard.
  if (view.isFixedLayout || view.renderer?.getContents().length) {
    view.close();
  }
  view.remove();
}

// Foliate lays the book out again on every `flow` write, even an unchanged one.
function setRendererAttribute(
  view: FoliateView,
  name: string,
  value: string,
): boolean {
  if (view.renderer.getAttribute(name) === value) return false;
  view.renderer.setAttribute(name, value);
  return true;
}

/**
 * Shows a book with the reader's settings. Fixed-layout books position their
 * own pages, so only the paper around them changes.
 *
 * @example applyEpubSettings(view, host, settings);
 */
export function applyEpubSettings(
  view: FoliateView,
  host: HTMLElement,
  settings: EpubViewSettings,
): void {
  const colors = readPaperInk(settings.paper);
  host.style.background = colors.paper;
  // Inherited by the book's scroller: a quiet thumb on the paper itself.
  host.style.scrollbarColor = `color-mix(in oklab, ${colors.ink} 25%, transparent) transparent`;
  if (view.isFixedLayout) return;
  const columnsChanged = setRendererAttribute(
    view,
    "max-column-count",
    settings.pagesPerView,
  );
  const flowChanged = setRendererAttribute(view, "flow", settings.flow);
  const widthChanged = setRendererAttribute(
    view,
    "max-inline-size",
    `${EPUB_COLUMN_WIDTH_PX[settings.columnWidth]}px`,
  );
  // Foliate only updates a CSS variable for `max-column-count`; flow and
  // max-inline-size already re-render.
  if (
    columnsChanged &&
    !flowChanged &&
    !widthChanged &&
    hasLiveDocument(view)
  ) {
    view.renderer.render?.();
  }
  const origin =
    window.location.origin === "null" ? "" : window.location.origin;
  const styles = buildBookStyles({
    fontScale: settings.fontScale,
    font: settings.font,
    paper: settings.paper,
    colors,
    origin,
  });
  if (appliedStyles.get(view) !== styles) {
    appliedStyles.set(view, styles);
    view.renderer.setStyles(styles);
  }
}

/**
 * Keeps reflowable text this far clear of the top and bottom edges, where
 * floating controls may sit. Foliate's own default is 48px.
 *
 * @example applyEpubMargin(view, 96);
 */
export function applyEpubMargin(view: FoliateView, margin: number): void {
  if (view.isFixedLayout) return;
  if (!setRendererAttribute(view, "margin", `${margin}px`)) return;
  // The attribute only sets a CSS variable; scrolled text reads it on layout.
  if (hasLiveDocument(view)) view.renderer.render?.();
}

/**
 * Turns foliate-js's sliding page transition on or off for reflowable books.
 *
 * @example applyEpubAnimated(view, true);
 */
export function applyEpubAnimated(view: FoliateView, animated: boolean): void {
  if (view.isFixedLayout) return;
  view.renderer.toggleAttribute("animated", animated);
}

// A saved CFI can stop resolving when the book file changes; the saved
// progress then still lands near the same place.
function startTarget(
  view: FoliateView,
  location: string | null,
  progress: number | null,
): string | { fraction: number } | null {
  if (location) {
    const resolved = view.resolveNavigation(location) as
      | { index: number }
      | undefined;
    if (resolved && view.book.sections[resolved.index]) return location;
  }
  return progress === null ? null : { fraction: progress };
}

function listen(
  view: FoliateView,
  update: (change: Partial<FoliateViewState>) => void,
): void {
  view.addEventListener("relocate", (event) => {
    const { renderer } = view;
    update({
      location: (event as CustomEvent<FoliateLocation>).detail,
      // Only paged text has page edges; reading them costs a layout.
      pageEdges:
        renderer.getAttribute("flow") === "paginated"
          ? { atStart: renderer.atStart, atEnd: renderer.atEnd }
          : null,
    });
  });
  view.addEventListener("load", () => {
    update({ docs: view.renderer.getContents().map(({ doc }) => doc) });
  });
  // foliate-js would open the link with access back to this page.
  view.addEventListener("external-link", (event) => {
    event.preventDefault();
    const { href_ } = (event as CustomEvent<{ href_: string }>).detail;
    window.open(href_, "_blank", "noopener,noreferrer");
  });
  view.history.addEventListener("index-change", () => {
    update({ canGoBack: view.history.canGoBack });
  });
}

// Listens on the renderer, which says why it moved. "anchor" is foliate-js
// putting the same text back after a resize, new styles, or a loaded image. Any
// touch ends in a "snap" to a page, which for a tap is the one already shown.
function listenForMoves(
  view: FoliateView,
  update: (change: Partial<FoliateViewState>) => void,
): void {
  let shown = view.lastLocation?.cfi;
  view.renderer.addEventListener("relocate", (event) => {
    const { reason } = (event as CustomEvent<{ reason?: string }>).detail;
    const now = view.lastLocation;
    const tapped = reason === "snap" && now?.cfi === shown;
    if (reason !== "anchor" && !tapped) update({ movedTo: now });
    shown = now?.cfi;
  });
}

/**
 * Downloads an EPUB, opens it in a `<foliate-view>` inside `hostRef`, and
 * moves to where the reader left off, then follows where reading goes.
 *
 * @example
 * const { open, location, docs } = useFoliateView({ hostRef, fileUrl, attempt, initialLocation, initialProgress, settings });
 */
export function useFoliateView({
  hostRef,
  fileUrl,
  attempt,
  initialLocation,
  initialProgress,
  settings,
}: UseFoliateViewOptions): FoliateViewState {
  const [state, setState] = useState<FoliateViewState>(INITIAL_STATE);
  // Read once when the book opens, so its first chapter lays out only once.
  const openingSettings = useEffectEvent(() => settings);
  const start = useRef({ initialLocation, initialProgress });

  // Layout effect so cleanup runs before React detaches the iframe on unmount:
  // once detached, `iframe.contentDocument` becomes null and foliate's
  // `View.destroy()` skips unobserving its ResizeObserver, which then throws
  // `this.document is null` inside `expand()`.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    let view: FoliateView | null = null;
    const update = (change: Partial<FoliateViewState>) => {
      if (!controller.signal.aborted)
        setState((current) => ({ ...current, ...change }));
    };
    setState(INITIAL_STATE);

    async function open() {
      // The viewer's code loads while the book downloads. A retry skips the
      // HTTP cache in case it kept a broken download.
      const [response] = await Promise.all([
        fetchReadingFile(fileUrl, attempt, controller.signal),
        import("foliate-js/view.js"),
      ]);
      const book = await openEpubBook(await response.blob());
      if (controller.signal.aborted || !host) return;
      const nextView = document.createElement("foliate-view") as FoliateView;
      nextView.className = "block size-full";
      view = nextView;
      host.replaceChildren(nextView);
      listen(nextView, update);
      await nextView.open(book);
      if (controller.signal.aborted) {
        closeFoliateView(nextView);
        return;
      }
      applyEpubSettings(nextView, host, openingSettings());
      update({ open: { status: "ready", view: nextView, book } });
      const { initialLocation: location, initialProgress: progress } =
        start.current;
      await nextView.init({
        lastLocation: startTarget(nextView, location, progress),
        showTextStart: true,
      });
      // Only now: opening the book reports a move that isn't the reader's.
      listenForMoves(nextView, update);
    }

    open().catch((error: unknown) => {
      update({
        open: {
          status: "failed",
          reason: error instanceof EpubDrmError ? "drm" : "unreadable",
        },
      });
    });
    return () => {
      controller.abort();
      if (view) {
        closeFoliateView(view);
        view = null;
      }
    };
  }, [hostRef, fileUrl, attempt]);

  return state;
}

/**
 * The book's print page numbers, when its publisher included them.
 * @example readPrintPages(book); // [{ label: "1", href: "c1.xhtml#p1" }, …]
 */
export function readPrintPages(book: FoliateBook): EpubPrintPage[] {
  return (book.pageList ?? []).map((item) => ({
    label: item.label.trim(),
    href: item.href,
  }));
}
