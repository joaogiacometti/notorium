import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { usePdfScrollLayout } from "@/components/pdfs/use-pdf-scroll-layout";

// Slides on a phone: a page placed at the top ends above the reading line.
const PHONE_COLUMN_HEIGHT = 812;
const SLIDE_HEIGHTS = Array.from({ length: 30 }, () => 206);

function SlideColumn({
  initialPage,
  pageHeights,
}: Readonly<{ initialPage: number; pageHeights: number[] }>) {
  const scrollRef = useRef<HTMLElement>(null);
  const layout = usePdfScrollLayout({ scrollRef, pageHeights, initialPage });
  const { currentPage, scrollToPage, followPageLink, goBack } = layout;
  return (
    <section ref={scrollRef}>
      <output>{currentPage}</output>
      <button type="button" onClick={() => scrollToPage(currentPage + 1)}>
        Next page
      </button>
      <button type="button" onClick={() => followPageLink(25)}>
        Link to page 25
      </button>
      <button type="button" onClick={goBack}>
        Back
      </button>
      <button
        type="button"
        onClick={() => layout.holdPoint({ clientX: 0, clientY: 700 })}
      >
        Pinch near the bottom
      </button>
      <button
        type="button"
        onClick={() =>
          layout.turnScreen(1, {
            padding: 4,
            chrome: { hidden: true, insets: { top: 49, bottom: 56 } },
          })
        }
      >
        Tap to turn
      </button>
      <div data-page-number={1} />
    </section>
  );
}

describe("the page being read when several pages fit the screen", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function scroller(): HTMLElement {
    const section = container.querySelector("section");
    if (!section) throw new Error("Expected the page column");
    return section;
  }

  function currentPage() {
    return container.querySelector("output")?.textContent;
  }

  function click(label: string) {
    const button = Array.from(container.querySelectorAll("button")).find(
      (candidate) => candidate.textContent === label,
    );
    act(() => button?.click());
  }

  function render(pageHeights: number[]) {
    act(() =>
      root.render(<SlideColumn initialPage={10} pageHeights={pageHeights} />),
    );
  }

  // jsdom lays nothing out, so the column has no height of its own.
  function setViewHeight(value: number) {
    Object.defineProperty(scroller(), "clientHeight", {
      value,
      configurable: true,
    });
  }

  // Browsers report every scroll, the reader's own included; jsdom reports none.
  function settleScroll() {
    act(() => {
      scroller().dispatchEvent(new Event("scroll"));
    });
  }

  function openSlides(pageHeights = SLIDE_HEIGHTS) {
    render(pageHeights);
    setViewHeight(PHONE_COLUMN_HEIGHT);
    settleScroll();
  }

  it("stays on the saved page after opening and after pages resize", () => {
    openSlides();
    expect(currentPage()).toBe("10");

    render(SLIDE_HEIGHTS.map((height) => height / 2));
    settleScroll();
    expect(currentPage()).toBe("10");
  });

  it("keeps the page being read when the screen turns partway through it", () => {
    openSlides(SLIDE_HEIGHTS.map((height) => height * 3));
    scroller().scrollTop += 300;
    settleScroll();
    expect(currentPage()).toBe("10");

    render(SLIDE_HEIGHTS);
    settleScroll();
    expect(currentPage()).toBe("10");
  });

  it("follows the reader's own scrolling", () => {
    openSlides();

    scroller().scrollTop += 600;
    settleScroll();

    expect(currentPage()).toBe("13");
  });

  it("stays on the page when the browser scrolls to fit a resized view", () => {
    openSlides();
    click("Link to page 25");
    settleScroll();
    const offset = scroller().scrollTop;

    for (const [viewHeight, browserOffset] of [
      [PHONE_COLUMN_HEIGHT + 600, offset - 600],
      [PHONE_COLUMN_HEIGHT, offset - 100],
    ]) {
      setViewHeight(viewHeight);
      scroller().scrollTop = browserOffset;
      settleScroll();
      expect(currentPage()).toBe("25");
    }
    expect(scroller().scrollTop).toBe(offset);

    scroller().scrollTop -= 400;
    settleScroll();
    expect(currentPage()).toBe("24");
  });

  it("moves one page per jump to the next page", () => {
    openSlides();

    click("Next page");
    settleScroll();

    expect(currentPage()).toBe("11");
  });

  it("reads the page a tap brings to the top", () => {
    openSlides();

    click("Tap to turn");
    settleScroll();

    // Pages 10 to 12 fit whole, so the turn starts at 13.
    expect(currentPage()).toBe("13");
  });

  it("moves off a page that zooming in pushes out of view", () => {
    openSlides();
    scroller().scrollTop += 100;
    settleScroll();
    expect(currentPage()).toBe("11");

    render(SLIDE_HEIGHTS.map((height) => height * 8));
    settleScroll();

    expect(currentPage()).toBe("10");
  });

  it("moves to the page a pinch zooms into", () => {
    openSlides();

    click("Pinch near the bottom");
    render(SLIDE_HEIGHTS.map((height) => height * 4));
    settleScroll();

    expect(currentPage()).toBe("12");
  });

  it("returns from a link to the page it left when the browser rounds offsets", () => {
    openSlides();
    let offset = scroller().scrollTop;
    Object.defineProperty(scroller(), "scrollTop", {
      get: () => offset,
      set: (next: number) => {
        offset = next - 0.1;
      },
    });
    click("Next page");
    settleScroll();

    click("Link to page 25");
    settleScroll();
    expect(currentPage()).toBe("25");
    click("Back");
    settleScroll();

    expect(currentPage()).toBe("11");
  });
});
