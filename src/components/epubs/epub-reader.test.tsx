import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EpubDrmError } from "@/components/epubs/epub-archive";
import { EpubReader } from "@/components/epubs/epub-reader";
import { EPUB_SINGLE_PAGE_QUERY } from "@/components/epubs/epub-view-settings";
import { PHONE_QUERY } from "@/components/reader/use-media-query";
import type { SaveFileReadingLocationForm } from "@/features/files/validation";
import { REDUCED_MOTION_QUERY } from "@/lib/ui/view-motion";

const SAVED_CFI = "epubcfi(/6/4!/4/2/1:0)";

class FakeReadingLocationStore {
  readonly saves: SaveFileReadingLocationForm[] = [];

  save = async (data: SaveFileReadingLocationForm) => {
    this.saves.push(data);
    return { success: true as const, folderId: "folder-1" };
  };
}

/** What a test's book opens to: a book, or the error opening it throws. */
class FakeBookShelf {
  outcomes: Array<FoliateBook | Error> = [];

  open = async (): Promise<FoliateBook> => {
    const next = this.outcomes.shift() ?? fakeBook();
    if (next instanceof Error) throw next;
    return next;
  };
}

const store = vi.hoisted(() => ({ current: null as unknown }));
const shelf = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/app/actions/files", () => ({
  saveFileReadingLocation: (data: SaveFileReadingLocationForm) =>
    (store.current as FakeReadingLocationStore).save(data),
}));
vi.mock("@/components/epubs/epub-book", () => ({
  openEpubBook: () => (shelf.current as FakeBookShelf).open(),
}));
// The fake element below stands in for the one this module registers.
vi.mock("foliate-js/view.js", () => ({}));

function fakeBook(overrides: Partial<FoliateBook> = {}): FoliateBook {
  return {
    sections: [{ size: 100 }, { size: 100 }, { size: 100 }],
    toc: [
      { label: "Loomings", href: "c1.xhtml" },
      { label: "The Carpet-Bag", href: "c2.xhtml" },
      { label: "The Spouter-Inn", href: "c3.xhtml" },
    ],
    ...overrides,
  };
}

/**
 * A `<foliate-view>` that records where it was asked to go and reports
 * locations as the real one does, through `relocate` events.
 */
class FakeFoliateView extends HTMLElement {
  static latest: FakeFoliateView | null = null;
  book = fakeBook();
  lastLocation: FoliateLocation | null = null;
  readonly calls: string[] = [];
  startedAt: unknown = undefined;
  closedWhileConnected: boolean | null = null;
  readonly history = Object.assign(new EventTarget(), {
    canGoBack: false,
    back: () => this.calls.push("back"),
  });
  readonly renderer = {
    attributes: new Map<string, string>(),
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    },
    hasAttribute(name: string) {
      return this.attributes.has(name);
    },
    setAttribute: (name: string, value: string) => {
      this.renderer.attributes.set(name, value);
      this.calls.push(`${name}=${value}`);
    },
    toggleAttribute: (name: string, force?: boolean) => {
      const next = force ?? !this.renderer.attributes.has(name);
      if (next) this.renderer.attributes.set(name, "");
      else this.renderer.attributes.delete(name);
      return next;
    },
    render: () => {
      this.calls.push("render");
    },
    goTo: async ({ index }: { index: number }) => {
      this.calls.push(`renderer goTo ${index}`);
      this.relocate({ section: index });
    },
    styles: "",
    setStyles: (styles: string) => {
      this.renderer.styles = styles;
    },
    contents: [] as { doc: Document }[],
    atStart: undefined as boolean | undefined,
    atEnd: undefined as boolean | undefined,
    getContents: () => this.renderer.contents,
  };

  get isFixedLayout() {
    return this.book.rendition?.layout === "pre-paginated";
  }

  connectedCallback() {
    FakeFoliateView.latest = this;
  }

  async open(book: FoliateBook) {
    this.book = book;
  }

  async init({ lastLocation }: { lastLocation?: unknown }) {
    this.startedAt = lastLocation;
    this.relocate({ section: 0 });
  }

  resolveNavigation(target: string) {
    return target === SAVED_CFI ? { index: 1 } : undefined;
  }

  // Like foliate-js, a jump through the view leaves a way back.
  async goTo(target: string | number) {
    this.calls.push(`goTo ${target}`);
    this.history.canGoBack = true;
    this.history.dispatchEvent(new Event("index-change"));
    if (typeof target === "number") this.relocate({ section: target });
  }

  async goToFraction(fraction: number) {
    this.calls.push(`goToFraction ${fraction}`);
  }

  async next() {
    this.calls.push("next");
  }

  async prev() {
    this.calls.push("prev");
  }

  close() {
    this.closedWhileConnected = this.isConnected;
  }

  /** Shows a chapter in a frame of its own, as foliate-js does. */
  loadChapter(): Document {
    const doc = document.implementation.createHTMLDocument("Chapter");
    this.renderer.contents = [{ doc }];
    this.dispatchEvent(new Event("load"));
    return doc;
  }

  relocate({ section, page }: { section: number; page?: string }) {
    const tocItem = this.book.toc?.[section];
    const location: FoliateLocation = {
      cfi: `epubcfi(/6/${(section + 1) * 2}!/4/2/1:0)`,
      fraction: section / 3,
      location: { current: section * 10, next: section * 10 + 1, total: 30 },
      section: { current: section, total: 3 },
      tocItem: tocItem ? { label: tocItem.label, href: tocItem.href } : null,
      pageItem: page ? { label: page } : null,
    };
    this.lastLocation = location;
    this.dispatchEvent(new CustomEvent("relocate", { detail: location }));
  }
}

if (!customElements.get("foliate-view")) {
  customElements.define("foliate-view", FakeFoliateView);
}

describe("EpubReader", () => {
  // The page around the reader: its controls' toolbar slot, then the reader.
  let container: HTMLDivElement;
  let toolbarSlot: HTMLDivElement;
  let root: Root;
  let saves: FakeReadingLocationStore;
  let books: FakeBookShelf;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    localStorage.clear();
    saves = new FakeReadingLocationStore();
    books = new FakeBookShelf();
    store.current = saves;
    shelf.current = books;
    FakeFoliateView.latest = null;
    vi.stubGlobal(
      "fetch",
      async () => new Response(new Blob(["book"]), { status: 200 }),
    );
    container = document.createElement("div");
    toolbarSlot = document.createElement("div");
    const mount = document.createElement("div");
    container.append(toolbarSlot, mount);
    document.body.append(container);
    root = createRoot(mount);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function openReader(
    start: { location?: string | null; progress?: number | null } = {},
  ) {
    await act(async () => {
      root.render(
        <EpubReader
          fileId="book-1"
          title="Moby-Dick"
          folderPath="Novels"
          fileUrl="/moby-dick.epub"
          initialLocation={start.location ?? null}
          initialProgress={start.progress ?? null}
          chrome={{
            floating: false,
            hidden: false,
            insets: { top: 0, bottom: 0 },
            onHiddenChange: () => {},
            toolbarSlot,
          }}
        />,
      );
    });
  }

  function view(): FakeFoliateView {
    const current = FakeFoliateView.latest;
    if (!current) throw new Error("Expected the book to open");
    return current;
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(container.querySelectorAll("button")).find(
      (candidate) =>
        candidate.getAttribute("aria-label") === label ||
        candidate.textContent?.trim() === label,
    );
    if (!found) throw new Error(`Expected a "${label}" button`);
    return found;
  }

  it("opens where the reader left off", async () => {
    await openReader({ location: SAVED_CFI, progress: 0.4 });

    expect(view().startedAt).toBe(SAVED_CFI);
  });

  it("falls back to the saved progress when the location no longer resolves", async () => {
    await openReader({ location: "epubcfi(/6/99!/4)", progress: 0.4 });

    expect(view().startedAt).toEqual({ fraction: 0.4 });
  });

  it("steps by chapter while scrolled and by page while paged", async () => {
    await openReader();
    await act(async () => button("Next chapter").click());
    expect(view().calls).toContain("renderer goTo 1");

    act(() => root.unmount());
    root = createRoot(container.lastElementChild as HTMLElement);
    localStorage.setItem("notorium:epub-flow", "paginated");
    await openReader();
    await act(async () => button("Next page").click());
    expect(view().calls).toContain("next");
  });

  it("steps by chapter with the side arrows while scrolled", async () => {
    await openReader();
    const press = (key: string) =>
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true }),
        );
      });

    press("ArrowRight");
    expect(view().calls).toContain("renderer goTo 1");
    press("ArrowLeft");
    expect(view().calls).toContain("renderer goTo 0");
    press("ArrowDown");
    expect(view().calls.filter((call) => call.includes("goTo"))).toHaveLength(
      2,
    );
  });

  it("leaves Shift with an arrow to extend a selection", async () => {
    await openReader();
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowRight",
          shiftKey: true,
          bubbles: true,
        }),
      );
    });

    expect(view().calls.some((call) => call.includes("goTo"))).toBe(false);
  });

  it("does not turn the page from a tap on the side of the book", async () => {
    localStorage.setItem("notorium:epub-flow", "paginated");
    await openReader();
    let chapter = document;
    act(() => {
      chapter = view().loadChapter();
    });
    view().getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 800 });
    const tap = (clientX: number) =>
      act(async () => {
        chapter.body.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            pointerType: "touch",
          }),
        );
        chapter.body.dispatchEvent(
          new MouseEvent("click", { bubbles: true, clientX }),
        );
      });

    await tap(560);
    await tap(20);

    expect(view().calls).not.toContain("next");
    expect(view().calls).not.toContain("prev");
  });

  it("enables sliding page transitions unless reduced motion is preferred", async () => {
    await openReader();
    expect(view().renderer.hasAttribute("animated")).toBe(true);

    act(() => root.unmount());
    root = createRoot(container.lastElementChild as HTMLElement);
    const matchMedia = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...matchMedia(query),
      matches: query === REDUCED_MOTION_QUERY,
    }));
    await openReader();
    expect(view().renderer.hasAttribute("animated")).toBe(false);
  });

  it("turns a fixed-layout book's pages from the keyboard", async () => {
    books.outcomes = [fakeBook({ rendition: { layout: "pre-paginated" } })];
    await openReader();

    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });

    expect(view().calls).toContain("next");
  });

  it("jumps to a print page the reader types", async () => {
    books.outcomes = [
      fakeBook({
        pageList: ["1", "2", "3", "xii"].map((label) => ({
          label,
          href: `c2.xhtml#page-${label}`,
        })),
      }),
    ];
    await openReader();
    act(() => view().relocate({ section: 1, page: "2" }));

    const field = container.querySelector<HTMLInputElement>(
      "input[aria-label='Page number']",
    );
    expect(field?.value).toBe("2");
    expect(container.textContent).toContain("of xii");
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setValue?.call(field, "XII");
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => field?.form?.requestSubmit());

    expect(view().calls).toContain("goTo c2.xhtml#page-xii");
  });

  it("saves where reading settles", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await openReader();
    act(() => view().relocate({ section: 2 }));
    expect(saves.saves).toEqual([]);

    act(() => vi.advanceTimersByTime(1500));

    expect(saves.saves).toEqual([
      {
        id: "book-1",
        location: "epubcfi(/6/6!/4/2/1:0)",
        progress: 20 / 30,
      },
    ]);
  });

  it("explains that a DRM-protected book can't be opened", async () => {
    books.outcomes = [new EpubDrmError("protected")];
    await openReader();

    expect(container.querySelector("[role='alert']")?.textContent).toContain(
      "protected by DRM",
    );
    expect(() => button("Retry")).toThrow();
  });

  it("retries a book that couldn't be loaded", async () => {
    books.outcomes = [new Error("not a zip")];
    await openReader();
    expect(container.querySelector("[role='alert']")?.textContent).toContain(
      "Couldn't load this book.",
    );

    await act(async () => button("Retry").click());

    expect(container.querySelector("[role='alert']")).toBeNull();
    expect(
      container.querySelector("fieldset[aria-label='EPUB reading controls']"),
    ).not.toBeNull();
  });
  it("closes the view settings when the reader presses the book", async () => {
    await openReader();
    const chapter = view().loadChapter();
    await act(async () => {
      button("View settings").dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      );
      button("View settings").click();
    });
    const settings = () =>
      document.querySelector('[role="dialog"][aria-label="View settings"]');
    expect(settings()).not.toBeNull();
    // Overlays start listening for outside presses a tick after opening.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    await act(async () => {
      chapter.body.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      );
      chapter.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(settings()).toBeNull();
  });

  it("offers a way back after a jump but not after stepping", async () => {
    await openReader();
    await act(async () => button("Next chapter").click());
    expect(() => button("Back to previous location")).toThrow();

    await act(async () => button("Table of contents").click());
    await act(async () => button("The Spouter-Inn").click());

    expect(button("Back to previous location")).toBeDefined();
  });

  it("can't step past the book's first or last chapter", async () => {
    await openReader();
    expect(button("Previous chapter").disabled).toBe(true);
    expect(button("Next chapter").disabled).toBe(false);

    act(() => view().relocate({ section: 2 }));

    expect(button("Previous chapter").disabled).toBe(false);
    expect(button("Next chapter").disabled).toBe(true);
  });

  it("can't turn past the last page of a paged book", async () => {
    await openReader();
    await act(async () => button("View settings").click());
    await act(async () => button("2 pages").click());
    view().renderer.atStart = false;
    view().renderer.atEnd = true;

    // The last page of a book whose last chapter isn't linear.
    act(() => view().relocate({ section: 1 }));

    expect(button("Previous page").disabled).toBe(false);
    expect(button("Next page").disabled).toBe(true);
  });

  it("applies and remembers the reader's chosen font", async () => {
    await openReader();
    expect(view().renderer.styles).not.toContain("OpenDyslexic");

    await act(async () => button("View settings").click());
    const fontTrigger = container.querySelector<HTMLElement>(
      '[role="combobox"][aria-label="Font"]',
    );
    await act(async () => {
      fontTrigger?.focus();
      fontTrigger?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent === "OpenDyslexic");
    await act(async () => {
      option?.focus();
      option?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

    expect(fontTrigger?.textContent).toBe("OpenDyslexic");
    expect(view().renderer.styles).toContain("OpenDyslexic");
    expect(localStorage.getItem("notorium:epub-font")).toBe("opendyslexic");

    act(() => root.unmount());
    root = createRoot(container.lastElementChild as HTMLElement);
    await openReader();

    expect(view().renderer.styles).toContain("OpenDyslexic");
  });

  it("disables font selection on fixed-layout books", async () => {
    books.outcomes = [fakeBook({ rendition: { layout: "pre-paginated" } })];
    await openReader();
    await act(async () => button("View settings").click());

    const fontTrigger = container.querySelector<HTMLElement>(
      '[role="combobox"][aria-label="Font"]',
    );
    expect(fontTrigger?.matches(":disabled")).toBe(true);
    expect(localStorage.getItem("notorium:epub-font")).toBeNull();
  });

  it("closes foliate-js before React detaches the iframe on unmount", async () => {
    await openReader();
    const opened = view();
    act(() => {
      opened.loadChapter();
    });

    act(() => root.unmount());

    expect(opened.closedWhileConnected).toBe(true);
  });

  it("skips closing a reflowable view when unmounted before a chapter loads", async () => {
    await openReader();
    const opened = view();

    act(() => root.unmount());

    expect(opened.closedWhileConnected).toBeNull();
    expect(opened.isConnected).toBe(false);
  });

  it("lets the reader choose 1 or 2 pages in paged layout and remembers it", async () => {
    await openReader();
    act(() => {
      view().loadChapter();
    });
    await act(async () => button("View settings").click());
    expect(button("Scrolled").getAttribute("aria-pressed")).toBe("true");

    await act(async () => button("2 pages").click());
    expect(button("2 pages").getAttribute("aria-pressed")).toBe("true");
    expect(view().renderer.getAttribute("flow")).toBe("paginated");
    expect(view().renderer.getAttribute("max-column-count")).toBe("2");

    await act(async () => button("1 page").click());
    expect(button("1 page").getAttribute("aria-pressed")).toBe("true");
    expect(view().renderer.getAttribute("flow")).toBe("paginated");
    expect(view().renderer.getAttribute("max-column-count")).toBe("1");
    expect(view().calls).toContain("render");
    expect(localStorage.getItem("notorium:epub-pages-per-view")).toBe("1");

    act(() => root.unmount());
    root = createRoot(container.lastElementChild as HTMLElement);
    await openReader();

    expect(view().renderer.getAttribute("flow")).toBe("paginated");
    expect(view().renderer.getAttribute("max-column-count")).toBe("1");
  });

  it("collapses layout to Scrolled and Paged on narrow or portrait screens without overwriting pages per view", async () => {
    const matchMedia = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...matchMedia(query),
      matches: query === EPUB_SINGLE_PAGE_QUERY,
    }));
    localStorage.setItem("notorium:epub-pages-per-view", "1");

    await openReader();
    await act(async () => button("View settings").click());

    expect(button("Scrolled").getAttribute("aria-pressed")).toBe("true");
    expect(button("Paged").getAttribute("aria-pressed")).toBe("false");
    expect(() => button("1 page")).toThrow();
    expect(() => button("2 pages")).toThrow();

    await act(async () => button("Paged").click());

    expect(button("Paged").getAttribute("aria-pressed")).toBe("true");
    expect(view().renderer.getAttribute("flow")).toBe("paginated");
    expect(localStorage.getItem("notorium:epub-pages-per-view")).toBe("1");
  });

  it("disables layout selection on fixed-layout books", async () => {
    books.outcomes = [fakeBook({ rendition: { layout: "pre-paginated" } })];
    await openReader();
    await act(async () => button("View settings").click());

    expect(button("Scrolled").matches(":disabled")).toBe(true);
    expect(button("1 page").matches(":disabled")).toBe(true);
    expect(button("2 pages").matches(":disabled")).toBe(true);
    await act(async () => button("1 page").click());
    expect(localStorage.getItem("notorium:epub-pages-per-view")).toBeNull();
  });

  it("applies and remembers the green page color", async () => {
    document.documentElement.style.setProperty(
      "--paper-green",
      "oklch(0.91 0.045 148)",
    );
    document.documentElement.style.setProperty(
      "--paper-green-ink",
      "oklch(0.21 0 0)",
    );
    try {
      await openReader();
      await act(async () => button("View settings").click());
      const green = container
        .querySelector('[data-paper-swatch="green"]')
        ?.closest("button");
      if (!green) throw new Error('Expected a "Green" page color button');

      await act(async () => green.click());

      expect(green.getAttribute("aria-pressed")).toBe("true");
      expect(localStorage.getItem("notorium:epub-paper")).toBe("green");
      expect(view().renderer.styles).toContain("oklch(0.91 0.045 148)");
      expect(view().renderer.styles).toContain("color-scheme: light");

      act(() => root.unmount());
      root = createRoot(container.lastElementChild as HTMLElement);
      await openReader();

      expect(view().renderer.styles).toContain("oklch(0.91 0.045 148)");
    } finally {
      document.documentElement.style.removeProperty("--paper-green");
      document.documentElement.style.removeProperty("--paper-green-ink");
    }
  });

  describe("table of contents", () => {
    afterEach(() => vi.restoreAllMocks());

    function contentsEntry(title: string): HTMLButtonElement {
      const found = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          'nav[aria-label="Table of contents"] button',
        ),
      ).find((candidate) => candidate.textContent?.trim() === title);
      if (!found) throw new Error(`Expected a "${title}" contents entry`);
      return found;
    }

    function currentEntry(): string | undefined {
      return document
        .querySelector('nav[aria-label="Table of contents"] [aria-current]')
        ?.textContent?.trim();
    }

    function contentsOpen(): boolean {
      return document.querySelector("#epub-table-of-contents") !== null;
    }

    it("covers the book on phones and closes once a chapter opens", async () => {
      const matchMedia = window.matchMedia;
      vi.stubGlobal("matchMedia", (query: string) => ({
        ...matchMedia(query),
        matches: query === PHONE_QUERY,
      }));
      await openReader();
      await act(async () => button("Table of contents").click());

      const sheet = document.querySelector('[role="dialog"]');
      expect(sheet?.textContent).toContain("Moby-Dick");
      expect(currentEntry()).toBe("Loomings");

      await act(async () => contentsEntry("The Spouter-Inn").click());

      expect(view().calls).toContain("goTo c3.xhtml");
      expect(contentsOpen()).toBe(false);
    });

    it("stays beside the book on wider screens and follows the chapter being read", async () => {
      await openReader();
      await act(async () => button("Table of contents").click());

      await act(async () => contentsEntry("The Spouter-Inn").click());
      act(() => view().relocate({ section: 2 }));

      expect(view().calls).toContain("goTo c3.xhtml");
      expect(currentEntry()).toBe("The Spouter-Inn");
      expect(contentsOpen()).toBe(true);
    });

    it("closes beside the book on a press outside it or Esc", async () => {
      await openReader();
      const chapter = view().loadChapter();
      await act(async () => button("Table of contents").click());

      await act(async () => {
        chapter.body.dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true }),
        );
      });
      expect(contentsOpen()).toBe(false);

      await act(async () => button("Table of contents").click());
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(contentsOpen()).toBe(false);
    });

    it("takes Esc for itself, before zen mode sees it", async () => {
      // Zen mode listens on the document from before the contents open, and
      // leaves on any Esc nothing else has taken.
      const escapesLeft: boolean[] = [];
      const zen = (event: KeyboardEvent) => {
        if (event.key === "Escape") escapesLeft.push(!event.defaultPrevented);
      };
      document.addEventListener("keydown", zen);
      try {
        await openReader();
        await act(async () => button("Table of contents").click());
        act(() => {
          document.body.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Escape",
              bubbles: true,
              cancelable: true,
            }),
          );
        });

        expect(contentsOpen()).toBe(false);
        expect(escapesLeft).toEqual([false]);
      } finally {
        document.removeEventListener("keydown", zen);
      }
    });

    it("scrolls the chapter being read into view when it is out of sight", async () => {
      // jsdom has no layout: a short list with the current entry far below.
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
        100,
      );
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
        36,
      );
      vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
        function (this: HTMLElement) {
          return this.textContent?.trim() === "The Spouter-Inn" ? 400 : 0;
        },
      );
      await openReader();
      await act(async () => button("Table of contents").click());
      const list = document.querySelector<HTMLElement>(
        'nav[aria-label="Table of contents"]',
      );
      expect(list?.scrollTop).toBe(0);

      act(() => view().relocate({ section: 2 }));

      expect(list?.scrollTop).toBe(400 - (100 - 36) / 2);
    });
  });
});
