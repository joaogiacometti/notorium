import { describe, expect, it } from "vitest";
import {
  buildPageTops,
  type PageLayout,
  PDF_PAGE_GAP_PX,
} from "@/components/pdfs/pdf-page-layout";
import {
  type ReadingWindow,
  screenTurnOffset,
} from "@/components/pdfs/pdf-screen-turn";

function pages(...heights: number[]): PageLayout {
  return { tops: buildPageTops(heights, PDF_PAGE_GAP_PX), heights };
}

// A window 800px tall whose pages sit 16px clear of its edges.
const VIEW: ReadingWindow = {
  start: -16,
  height: 800,
  margin: 16,
  overlap: 40,
};

describe("screenTurnOffset", () => {
  it("moves from page to page when pages fit the window", () => {
    const layout = pages(700, 700, 700);

    expect(screenTurnOffset(layout, 0, VIEW, 1)).toBe(712);
    expect(screenTurnOffset(layout, 712, VIEW, 1)).toBe(1424);
    expect(screenTurnOffset(layout, 1424, VIEW, -1)).toBe(712);
  });

  it("steps down a tall page by screenfuls, then to the next page's top", () => {
    const layout = pages(2000, 2000);

    const stops = [0];
    for (let turn = 0; turn < 4; turn++)
      stops.push(screenTurnOffset(layout, stops.at(-1) as number, VIEW, 1));

    // 760 a screenful (800 less the overlap), then the page's bottom in view.
    expect(stops).toEqual([0, 760, 1232, 2012, 2772]);
  });

  it("goes back to the end of a tall previous page, then a screenful up", () => {
    const layout = pages(2000, 2000);

    expect(screenTurnOffset(layout, 2012, VIEW, -1)).toBe(1232);
    expect(screenTurnOffset(layout, 1232, VIEW, -1)).toBe(472);
  });

  it("moves a full screenful from wherever the reader scrolled to", () => {
    const layout = pages(3000);

    expect(screenTurnOffset(layout, 755, VIEW, 1)).toBe(1515);
    expect(screenTurnOffset(layout, 765, VIEW, -1)).toBe(5);
  });

  it("goes to the first page not fully shown when several fit", () => {
    const layout = pages(300, 300, 300, 300);

    // Pages one and two fit in view; page three is cut off.
    expect(screenTurnOffset(layout, 0, VIEW, 1)).toBe(624);
  });

  it("stays put at either end of the document", () => {
    const layout = pages(700, 700);

    expect(screenTurnOffset(layout, 0, VIEW, -1)).toBe(0);
    expect(screenTurnOffset(layout, 712, VIEW, 1)).toBe(712);
  });

  it("uses the room hidden controls leave above the pages", () => {
    // The column's top padding holds 60px for a top bar that slid away.
    const uncovered: ReadingWindow = { ...VIEW, start: -76 };

    expect(screenTurnOffset(pages(600, 600), 0, uncovered, 1)).toBe(672);
  });
});
