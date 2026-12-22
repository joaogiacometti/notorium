import {
  findPageAtOffset,
  type PageLayout,
} from "@/components/pdfs/pdf-page-layout";

/** Scroll offsets this close count as the same place. */
export const SAME_OFFSET_PX = 1;

/** The part of the scroll column the reader sees clear of the controls. */
export interface ReadingWindow {
  /** Where it starts, in page-column offsets, relative to the scroll offset. */
  start: number;
  height: number;
  /** Room kept between a page's edge and the window's edge. */
  margin: number;
  /** How much of the last screenful stays in view when moving through a tall page. */
  overlap: number;
}

/**
 * The scroll offset one turn forward or back reaches. A page that fits lands
 * whole, top first; a page taller than the window moves a screenful at a time
 * from where the reader is, up to its bottom or top edge. Returns `offset` at
 * either end of the document.
 *
 * @example screenTurnOffset({ tops: [0, 1012], heights: [1000, 1000] }, 0, { start: -16, height: 1100, margin: 16, overlap: 40 }, 1); // 1012
 */
export function screenTurnOffset(
  layout: PageLayout,
  offset: number,
  view: ReadingWindow,
  direction: 1 | -1,
): number {
  const { tops, heights } = layout;
  const visibleTop = offset + view.start;
  const visibleBottom = visibleTop + view.height;
  const step = Math.max(SAME_OFFSET_PX, view.height - view.overlap);
  // Offsets that show a page's top edge, or its bottom edge, in the window.
  const topOf = (index: number) => tops[index] - view.start - view.margin;
  const bottomOf = (index: number) =>
    tops[index] + heights[index] - view.start - view.height + view.margin;
  // Page numbers are 1-based, so these are one page past each edge of view.
  const first = findPageAtOffset(tops, visibleTop) - 2;
  const last = findPageAtOffset(tops, visibleBottom);

  if (direction === 1) {
    const end = Math.min(last, tops.length - 1);
    for (let index = Math.max(0, first); index <= end; index++) {
      const cutOff =
        tops[index] + heights[index] >
        visibleBottom - view.margin + SAME_OFFSET_PX;
      if (!cutOff) continue;
      if (topOf(index) > offset + SAME_OFFSET_PX) return topOf(index);
      return Math.min(offset + step, Math.max(offset, bottomOf(index)));
    }
    return offset;
  }
  const end = Math.max(0, first);
  for (let index = Math.min(last, tops.length - 1); index >= end; index--) {
    const cutOff = tops[index] < visibleTop + view.margin - SAME_OFFSET_PX;
    if (!cutOff) continue;
    const bottom = Math.max(topOf(index), bottomOf(index));
    if (bottom < offset - SAME_OFFSET_PX) return bottom;
    return Math.max(offset - step, topOf(index));
  }
  return offset;
}
