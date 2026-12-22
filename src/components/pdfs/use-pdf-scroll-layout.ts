"use client";

import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  buildPageTops,
  findPageAtOffset,
  type PageLayout,
  PDF_PAGE_GAP_PX,
  type ScrollAnchor,
  scrollAnchorAt,
  scrollOffsetOf,
} from "@/components/pdfs/pdf-page-layout";
import {
  SAME_OFFSET_PX,
  screenTurnOffset,
} from "@/components/pdfs/pdf-screen-turn";
import type { ReaderChrome } from "@/components/reader/reader-chrome";

// The reading line sits a third of the way down the viewport: the page that
// crosses it is the page being read.
const READING_LINE_RATIO = 1 / 3;
// Lines kept on screen across a screenful turn of a tall page, so the reader
// finds their place again.
const SCREEN_TURN_OVERLAP_PX = 40;

interface PdfScrollLayoutInput {
  scrollRef: RefObject<HTMLElement | null>;
  pageHeights: number[];
  initialPage: number;
}

export interface PdfScrollLayout {
  currentPage: number;
  /**
   * Keeps what is under a viewport point in place through the next page
   * resize, instead of what is at the top of the column: zoom gestures.
   */
  holdPoint: (point: { clientX: number; clientY: number }) => void;
  scrollToPage: (page: number) => void;
  /**
   * Moves one page or screenful forward or back (`screenTurnOffset`), in the
   * column left clear of the controls; pages sit `padding` inside it.
   */
  turnScreen: (
    direction: 1 | -1,
    room: { padding: number; chrome: Pick<ReaderChrome, "hidden" | "insets"> },
  ) => void;
  followPageLink: (page: number) => void;
  canGoBack: boolean;
  goBack: () => void;
}

interface HeldPoint {
  /** How far below the column's top edge the point sits. */
  top: number;
  clientX: number;
  /** The point's horizontal position as a fraction of a page's width. */
  pageFraction: number;
}

// Pages share one width and are centered together, so any one of them places
// a point horizontally.
function firstPageOf(scroller: HTMLElement): Element | null {
  return scroller.querySelector("[data-page-number]");
}

function haveSameHeights(left: number[], right: number[]): boolean {
  return (
    left === right ||
    (left.length === right.length &&
      left.every((height, index) => height === right[index]))
  );
}

interface ShownLayout extends PageLayout {
  viewHeight: number;
}

/** A spot to show at the column's top, and the page being read there. */
interface ReadingPlace {
  anchor: ScrollAnchor;
  page: number;
}

function pageAtReadingLine(layout: PageLayout, scroller: HTMLElement): number {
  return findPageAtOffset(
    layout.tops,
    scroller.scrollTop + scroller.clientHeight * READING_LINE_RATIO,
  );
}

function isPageOnScreen(
  { tops, heights }: PageLayout,
  page: number,
  scroller: HTMLElement,
): boolean {
  const top = tops[page - 1] - scroller.scrollTop;
  return top < scroller.clientHeight && top + heights[page - 1] > 0;
}

/**
 * Opens at the saved page and follows the page being read as the user scrolls
 * or jumps. A new layout (zoom, rotation, a resized window, real page sizes
 * arriving) puts the same spot back at the top and doesn't change the page
 * being read, so short pages sharing the screen don't push the reader on to the
 * next one.
 *
 * @example
 * const { currentPage, scrollToPage } = usePdfScrollLayout({ scrollRef, pageHeights, initialPage });
 */
export function usePdfScrollLayout({
  scrollRef,
  pageHeights,
  initialPage,
}: PdfScrollLayoutInput): PdfScrollLayout {
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [linkHistory, setLinkHistory] = useState<ReadingPlace[]>([]);
  const layout: PageLayout = {
    tops: buildPageTops(pageHeights, PDF_PAGE_GAP_PX),
    heights: pageHeights,
  };
  // What is on screen; null until pages have sizes.
  const shownLayoutRef = useRef<ShownLayout | null>(null);
  // What the user last put at the column's top. Only their moves change it, so
  // it survives any number of layouts without rounding away from its spot.
  const anchorRef = useRef<ScrollAnchor>({ page: initialPage, fraction: 0 });
  // The offset that goes with it, which tells the user's scroll events from
  // the ones the reader's own scrolls cause.
  const lastScrollTopRef = useRef(0);
  const heldPointRef = useRef<HeldPoint | null>(null);

  // Every scroll the reader makes itself goes through here. `page` is the page
  // being read there; if it isn't on screen, the reading line decides. Offsets
  // are read back because browsers round them. Declared before the effect that
  // calls it, or React Compiler skips the whole hook.
  function moveTo(
    scroller: HTMLElement,
    offset: number,
    page: number,
    anchor?: ScrollAnchor,
  ) {
    scroller.scrollTop = offset;
    lastScrollTopRef.current = scroller.scrollTop;
    anchorRef.current = anchor ?? scrollAnchorAt(layout, scroller.scrollTop);
    setCurrentPage(
      isPageOnScreen(layout, page, scroller)
        ? page
        : pageAtReadingLine(layout, scroller),
    );
  }

  function returnTo(scroller: HTMLElement, { anchor, page }: ReadingPlace) {
    moveTo(scroller, scrollOffsetOf(layout, anchor), page, anchor);
  }

  // Puts the reading place back when pages or the view changed size, and tells
  // whether they had.
  const fitToSize = useEffectEvent((scroller: HTMLElement): boolean => {
    const shown = shownLayoutRef.current;
    const viewHeight = scroller.clientHeight;
    if (pageHeights.length === 0) return false;
    if (
      shown?.viewHeight === viewHeight &&
      haveSameHeights(shown.heights, pageHeights)
    )
      return false;
    shownLayoutRef.current = { ...layout, viewHeight };
    const held = heldPointRef.current;
    heldPointRef.current = null;
    if (!shown || !held) {
      returnTo(scroller, { anchor: anchorRef.current, page: currentPage });
      return true;
    }
    const point = scrollAnchorAt(shown, lastScrollTopRef.current + held.top);
    moveTo(scroller, scrollOffsetOf(layout, point) - held.top, currentPage);
    const page = firstPageOf(scroller);
    if (!page) return true;
    const box = page.getBoundingClientRect();
    scroller.scrollLeft +=
      box.left + held.pageFraction * box.width - held.clientX;
    return true;
  });

  useLayoutEffect(() => {
    if (scrollRef.current) fitToSize(scrollRef.current);
  });

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    function handleScroll() {
      const shown = shownLayoutRef.current;
      if (!scroller || !shown) return;
      // A point held for a resize that never came must not hijack a later one.
      heldPointRef.current = null;
      // Browsers scroll the column themselves to fit a view that changed size.
      if (fitToSize(scroller)) return;
      if (scroller.scrollTop === lastScrollTopRef.current) return;
      lastScrollTopRef.current = scroller.scrollTop;
      anchorRef.current = scrollAnchorAt(shown, scroller.scrollTop);
      setCurrentPage(pageAtReadingLine(shown, scroller));
    }
    scroller.addEventListener("scroll", handleScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", handleScroll);
  }, [scrollRef]);

  function scrollToPage(page: number) {
    const scroller = scrollRef.current;
    if (!scroller || pageHeights.length === 0) return;
    returnTo(scroller, { anchor: { page, fraction: 0 }, page });
  }

  function turnScreen(
    direction: 1 | -1,
    {
      padding,
      chrome,
    }: { padding: number; chrome: Pick<ReaderChrome, "hidden" | "insets"> },
  ) {
    const scroller = scrollRef.current;
    if (!scroller) return;
    // Pages start `padding` below the top bar's room, which a hidden bar frees.
    const freed = chrome.hidden ? chrome.insets.top : 0;
    const height = chrome.hidden
      ? scroller.clientHeight
      : scroller.clientHeight - chrome.insets.top - chrome.insets.bottom;
    const offset = screenTurnOffset(
      layout,
      scroller.scrollTop,
      {
        start: -padding - freed,
        height,
        margin: padding,
        overlap: SCREEN_TURN_OVERLAP_PX,
      },
      direction,
    );
    if (offset === scroller.scrollTop) return;
    const landed = offset - freed + SAME_OFFSET_PX;
    moveTo(scroller, offset, findPageAtOffset(layout.tops, landed));
  }

  function holdPoint(point: { clientX: number; clientY: number }) {
    const scroller = scrollRef.current;
    const page = scroller && firstPageOf(scroller);
    if (!scroller || !page) return;
    const box = page.getBoundingClientRect();
    heldPointRef.current = {
      top: point.clientY - scroller.getBoundingClientRect().top,
      clientX: point.clientX,
      pageFraction: box.width > 0 ? (point.clientX - box.left) / box.width : 0,
    };
  }

  function followPageLink(page: number) {
    const scroller = scrollRef.current;
    if (!scroller || pageHeights.length === 0) return;
    // A scroll this recent may not have sent its event yet.
    const { scrollTop } = scroller;
    const anchor =
      scrollTop === lastScrollTopRef.current
        ? anchorRef.current
        : scrollAnchorAt(layout, scrollTop);
    setLinkHistory((history) => [...history, { anchor, page: currentPage }]);
    scrollToPage(page);
  }

  function goBack() {
    const left = linkHistory.at(-1);
    const scroller = scrollRef.current;
    if (!left || !scroller || pageHeights.length === 0) return;
    returnTo(scroller, left);
    setLinkHistory((history) => history.slice(0, -1));
  }

  return {
    currentPage,
    holdPoint,
    scrollToPage,
    turnScreen,
    followPageLink,
    canGoBack: linkHistory.length > 0,
    goBack,
  };
}
