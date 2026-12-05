import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EpubDrmError } from "@/components/epubs/epub-archive";
import { EpubReader } from "@/components/epubs/epub-reader";
import type { SaveFileReadingLocationForm } from "@/features/files/validation";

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
  readonly history = Object.assign(new EventTarget(), {
    canGoBack: false,
    back: () => this.calls.push("back"),
  });
  readonly renderer = {
    attributes: new Map<string, string>(),
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    },
    setAttribute: (name: string, value: string) => {
      this.renderer.attributes.set(name, value);
      this.calls.push(`${name}=${value}`);
    },
    render: () => {},
    setStyles: () => {},
    getContents: () => [],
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

  async goTo(target: string | number) {
    this.calls.push(`goTo ${target}`);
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

  async goLeft() {
    this.calls.push("goLeft");
  }

  async goRight() {
    this.calls.push("goRight");
  }

  close() {}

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
    expect(view().calls).toContain("goTo 1");

    act(() => root.unmount());
    root = createRoot(container.lastElementChild as HTMLElement);
    localStorage.setItem("notorium:epub-flow", "paginated");
    await openReader();
    await act(async () => button("Next page").click());
    expect(view().calls).toContain("next");
  });

  it("turns a fixed-layout book's pages from the keyboard", async () => {
    books.outcomes = [fakeBook({ rendition: { layout: "pre-paginated" } })];
    await openReader();

    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });

    expect(view().calls).toContain("goRight");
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
});
