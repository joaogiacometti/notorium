import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EpubViewSettings } from "@/components/epubs/use-epub-view-memory";
import { useFoliateView } from "@/components/epubs/use-foliate-view";

vi.mock("@/components/epubs/epub-book", () => ({
  openEpubBook: async () => ({ sections: [{ size: 100 }] }),
}));
// The fake element below stands in for the one this module registers.
vi.mock("foliate-js/view.js", () => ({}));

const SAVED_CFI = "epubcfi(/6/2!/4/20/1:120)";
// The page the saved text falls on starts a few lines before it.
const OPENED_CFI = "epubcfi(/6/2!/4/18/1:0)";
const SETTINGS: EpubViewSettings = {
  flow: "paginated",
  pagesPerView: "1",
  fontScale: 100,
  font: "original",
  paper: "original",
  columnWidth: "medium",
};

/** Reports moves as foliate-js does: from its renderer, with a reason. */
class FakePagedView extends HTMLElement {
  static latest: FakePagedView | null = null;
  readonly isFixedLayout = false;
  readonly history = new EventTarget();
  readonly renderer = Object.assign(new EventTarget(), {
    getAttribute: () => null,
    setAttribute: () => {},
    setStyles: () => {},
    getContents: () => [],
  });
  book: FoliateBook | null = null;
  lastLocation: FoliateLocation | null = null;

  connectedCallback() {
    FakePagedView.latest = this;
  }

  async open(book: FoliateBook) {
    this.book = book;
  }

  async init() {
    this.move(OPENED_CFI, "navigation");
  }

  resolveNavigation() {
    return { index: 0 };
  }

  close() {}

  // foliate-js also ends every tap with a "snap" to the page already shown.
  move(
    cfi: string,
    reason: "navigation" | "page" | "snap" | "scroll" | "anchor",
  ) {
    this.lastLocation = { cfi, fraction: 0.5 };
    this.renderer.dispatchEvent(
      new CustomEvent("relocate", { detail: { reason } }),
    );
  }
}

if (!customElements.get("foliate-view")) {
  customElements.define("foliate-view", FakePagedView);
}

function Book() {
  const hostRef = useRef<HTMLDivElement>(null);
  const { movedTo } = useFoliateView({
    hostRef,
    fileUrl: "/book.epub",
    attempt: 0,
    initialLocation: SAVED_CFI,
    initialProgress: 0.5,
    settings: SETTINGS,
  });
  return (
    <>
      <div ref={hostRef} />
      <output>{movedTo?.cfi}</output>
    </>
  );
}

describe("where the reader moved to in a book", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    vi.stubGlobal("fetch", async () => new Response(new Blob(["book"])));
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<Book />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function movedTo() {
    return container.querySelector("output")?.textContent;
  }

  function move(...args: Parameters<FakePagedView["move"]>) {
    act(() => FakePagedView.latest?.move(...args));
  }

  it("is nowhere yet after opening, or after a tap that turns no page", () => {
    move(OPENED_CFI, "snap");
    expect(movedTo()).toBe("");

    move("epubcfi(/6/2!/4/30/1:0)", "snap");
    expect(movedTo()).toBe("epubcfi(/6/2!/4/30/1:0)");
  });

  it("follows a jump to another chapter, which is laid out before it is reported", () => {
    move("epubcfi(/6/4!/4/2/1:0)", "anchor");
    move("epubcfi(/6/4!/4/2/1:0)", "navigation");
    expect(movedTo()).toBe("epubcfi(/6/4!/4/2/1:0)");
  });

  it("follows page turns, scrolling, and jumps, and outlasts a new layout", () => {
    for (const reason of ["page", "scroll", "navigation"] as const) {
      move(`epubcfi(/6/2!/4/30/1:0[${reason}])`, reason);
      expect(movedTo()).toBe(`epubcfi(/6/2!/4/30/1:0[${reason}])`);
    }

    move("epubcfi(/6/2!/4/28/1:0)", "anchor");

    expect(movedTo()).toBe("epubcfi(/6/2!/4/30/1:0[navigation])");
  });
});
