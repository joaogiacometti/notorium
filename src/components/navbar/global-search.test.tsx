import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { GlobalSearch } from "@/components/navbar/global-search";
import { ShortcutsDialogOpenProvider } from "@/components/shortcuts/shortcuts-suspension-context";
import type { SearchData } from "@/features/search/types";
import { testDocument } from "@/test/document";

class FakeSearchApi {
  matches: SearchData = {
    notes: [],
    files: [],
    quizzes: [],
    conceptMaps: [],
    flashcards: [],
  };
  searchedQueries: string[] = [];
  /** When true, searches never settle, simulating a slow server. */
  holdSearches = false;
  /** When true, searches reject, simulating an unavailable server. */
  failSearches = false;

  fetchSearchData = async (query: string): Promise<SearchData> => {
    this.searchedQueries.push(query);
    if (this.failSearches) throw new Error("Search unavailable");
    return this.holdSearches ? new Promise(() => {}) : this.matches;
  };
}

let api = new FakeSearchApi();
const routerPushMock = vi.fn();
const openSettingsMock = vi.fn();
const setAppThemeMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: routerPushMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/read-api/search", () => ({
  fetchSearchData: (query: string) => api.fetchSearchData(query),
}));

vi.mock("@/lib/read-api/folders", () => ({
  fetchFolderOptions: async () => [],
}));

vi.mock("@/components/account/account-settings-provider", () => ({
  useOpenAccountSettings: () => openSettingsMock,
}));

vi.mock("@/components/navbar/use-theme-control", () => ({
  useThemeControl: () => ({ setAppTheme: setAppThemeMock }),
}));

vi.mock("@/components/navbar/search-create-dialogs", () => ({
  SearchCreateDialogs: ({ activeDialog }: { activeDialog: string | null }) =>
    activeDialog ? <div data-testid="create-dialog">{activeDialog}</div> : null,
}));

function note(id: string, title: string): SearchData["notes"][number] {
  return {
    id,
    title,
    content: testDocument(""),
    folderId: "folder-1",
    folderName: "Biology",
  };
}

function searchFile(
  id: string,
  title: string,
  type: SearchData["files"][number]["type"] = "pdf",
): SearchData["files"][number] {
  return { id, title, folderId: "folder-1", type, folderName: "Biology" };
}

function flashcard(
  id: string,
  front: string,
): SearchData["flashcards"][number] {
  return {
    id,
    front: testDocument(front),
    back: testDocument(""),
    folderId: "folder-1",
    folderName: "Biology",
    folderPath: "Biology",
  };
}

describe("GlobalSearch", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  let onOpenChange: Mock<(open: boolean) => void>;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    api = new FakeSearchApi();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    routerPushMock.mockClear();
    openSettingsMock.mockClear();
    setAppThemeMock.mockClear();
    onOpenChange = vi.fn<(open: boolean) => void>();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    // Timers, including the search debounce, run on fake time so tests don't
    // sleep through them.
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    queryClient.clear();
    container.remove();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // Each act() flushes React updates only when it exits, so the debounce
  // timer, the fetch, and the query notification need separate rounds.
  async function settle(rounds = 8) {
    for (let round = 0; round < rounds; round += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(40);
      });
    }
  }

  async function renderSearch(shortcutsDialogOpen = false) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ShortcutsDialogOpenProvider
            shortcutsDialogOpen={shortcutsDialogOpen}
          >
            <GlobalSearch userId="user-1" open onOpenChange={onOpenChange} />
          </ShortcutsDialogOpenProvider>
        </QueryClientProvider>,
      );
    });
    await settle();
  }

  async function typeQuery(value: string) {
    const input = document.querySelector<HTMLInputElement>("[cmdk-input]");
    if (!input) {
      throw new Error("Expected the search input to be rendered");
    }
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setValue?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
  }

  function optionLabels(): string[] {
    return Array.from(document.querySelectorAll("[cmdk-item]")).map(
      (item) => item.textContent?.trim() ?? "",
    );
  }

  async function clickOption(label: string) {
    const item = Array.from(document.querySelectorAll("[cmdk-item]")).find(
      (candidate) => candidate.textContent?.includes(label),
    );
    if (!item) {
      throw new Error(`Expected an option containing "${label}"`);
    }
    await act(async () => {
      item.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  }

  it("shows only commands before typing, without loading anything", async () => {
    await renderSearch();
    const labels = optionLabels();
    expect(labels).toContain("Create folder");
    expect(labels).toContain("Show keyboard shortcuts");
    expect(api.searchedQueries).toEqual([]);
    expect(document.body.textContent).not.toContain("Searching");
  });

  it("lists matching notes and flashcards once the user types", async () => {
    api.matches = {
      notes: [note("n1", "Cell cycle")],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [flashcard("f1", "Cell membrane")],
    };
    await renderSearch();
    await typeQuery("cell");

    const labels = optionLabels();
    expect(labels.some((label) => label.startsWith("Cell cycle"))).toBe(true);
    expect(labels.some((label) => label.startsWith("Cell membrane"))).toBe(
      true,
    );
  });

  it("renders flashcard math in results and still highlights the match", async () => {
    api.matches = {
      notes: [],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [
        flashcard(
          "f1",
          '<p>What is a normal (Gaussian) distribution <span data-type="inline-math" data-latex="\\mathcal{N}(\\mu, \\sigma^2)"></span>?</p>',
        ),
      ],
    };
    await renderSearch();
    await typeQuery("gaussian");

    const item = document.querySelector('[cmdk-item][data-value="f1"]');
    // Snippet math loads on demand.
    await act(vi.dynamicImportSettled);
    expect(item?.querySelector(".katex")).toBeTruthy();
    expect(item?.querySelector("mark")?.textContent).toBe("Gaussian");
    // KaTeX keeps the source in hidden MathML; only the surrounding text is plain.
    const plain = item?.cloneNode(true) as HTMLElement;
    for (const math of plain.querySelectorAll(".katex")) math.remove();
    expect(plain.textContent).not.toContain("\\mathcal");
  });

  it("filters commands without a server search for a one-character query", async () => {
    await renderSearch();
    await typeQuery("t");

    expect(optionLabels()).toContain("Theme: Dark");
    expect(optionLabels()).not.toContain("Create folder");
    expect(api.searchedQueries).toEqual([]);
  });

  it("lists matching commands together with server results", async () => {
    api.matches = {
      notes: [note("n1", "Folder notes")],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    await renderSearch();
    await typeQuery("folder");

    const labels = optionLabels();
    expect(api.searchedQueries).toEqual(["folder"]);
    expect(labels).toContain("Create folder");
    expect(labels.some((label) => label.startsWith("Folder notes"))).toBe(true);
    expect(labels).not.toContain("Theme: Dark");
  });

  it("shows a searching row instead of the empty message while searching", async () => {
    api.holdSearches = true;
    await renderSearch();
    await typeQuery("zzzz");

    expect(document.body.textContent).toContain("Searching");
    expect(document.body.textContent).not.toContain("No matching");
  });

  it("keeps previous matches while a refined search loads", async () => {
    api.matches = {
      notes: [note("n1", "Cell cycle")],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    await renderSearch();
    await typeQuery("cell");
    api.holdSearches = true;
    await typeQuery("cell c");

    expect(api.searchedQueries).toEqual(["cell", "cell c"]);
    expect(optionLabels().some((label) => label.startsWith("Cell cycle"))).toBe(
      true,
    );
    expect(document.body.textContent).not.toContain("Searching");
  });

  it("shows an empty message when nothing matches", async () => {
    await renderSearch();
    await typeQuery("zzzz");

    expect(document.body.textContent).toContain(
      "No matching commands, notes, files, quizzes, concept maps, or flashcards.",
    );
    const clear = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "Clear search",
    );
    await act(async () => clear?.click());
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]');
    expect(input?.value).toBe("");
    expect(document.activeElement).toBe(input);
  });

  it("reports a failed search with a retry instead of claiming nothing matches", async () => {
    api.failSearches = true;
    await renderSearch();
    await typeQuery("cell");

    expect(document.body.textContent).toContain(
      "Couldn't search your library.",
    );
    expect(document.body.textContent).not.toContain("No matching");

    api.failSearches = false;
    api.matches = {
      notes: [note("n1", "Cell cycle")],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    const retry = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "Retry",
    );
    await act(async () => {
      retry?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();

    expect(api.searchedQueries).toEqual(["cell", "cell"]);
    expect(optionLabels().some((label) => label.startsWith("Cell cycle"))).toBe(
      true,
    );
    expect(document.body.textContent).not.toContain("Couldn't search");
  });

  it("navigates and closes when a result is selected", async () => {
    api.matches = {
      notes: [note("n1", "Cell cycle")],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    await renderSearch();
    await typeQuery("cell");
    await clickOption("Cell cycle");

    expect(routerPushMock).toHaveBeenCalledWith(expect.stringContaining("n1"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("lists matching files and opens the reader when one is selected", async () => {
    api.matches = {
      notes: [],
      files: [searchFile("p1", "Cell biology textbook")],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    await renderSearch();
    await typeQuery("cell");
    await clickOption("Cell biology textbook");

    expect(routerPushMock).toHaveBeenCalledWith(
      "/folders/folder-1/documents/files/p1",
    );
  });

  it("tells PDF and EPUB results apart by icon and spoken name", async () => {
    api.matches = {
      notes: [],
      files: [
        searchFile("p1", "Cell paper", "pdf"),
        searchFile("e1", "Cell book", "epub"),
      ],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    };
    await renderSearch();
    await typeQuery("cell");

    const option = (label: string) =>
      Array.from(document.querySelectorAll("[cmdk-item]")).find((item) =>
        item.textContent?.includes(label),
      );
    const paper = option("Cell paper");
    const book = option("Cell book");
    expect(paper?.querySelector("svg")?.innerHTML).toBeDefined();
    expect(paper?.querySelector("svg")?.innerHTML).not.toBe(
      book?.querySelector("svg")?.innerHTML,
    );
    expect(paper?.textContent).toContain("Cell paper, PDF");
    expect(book?.textContent).toContain("Cell book, EPUB");
  });

  it("preselects and opens Review over creating a quiz for practice", async () => {
    await renderSearch();
    await typeQuery("practice");

    expect(optionLabels()).toEqual(["Go to Review", "Create quiz"]);
    expect(
      document
        .querySelector('[cmdk-item][aria-selected="true"]')
        ?.textContent?.trim(),
    ).toBe("Go to Review");

    await clickOption("Go to Review");
    expect(routerPushMock).toHaveBeenCalledWith("/review");
  });

  it("runs a command and closes the dialog", async () => {
    await renderSearch();
    await clickOption("Theme: Dark");

    expect(setAppThemeMock).toHaveBeenCalledWith("dark");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    ["Create note", "note"],
    ["Add file", "file"],
    ["Create quiz", "quiz"],
  ])("opens the dialog for %s", async (command, dialog) => {
    await renderSearch();
    await clickOption(command);
    await act(vi.dynamicImportSettled);

    expect(
      document.querySelector('[data-testid="create-dialog"]')?.textContent,
    ).toBe(dialog);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("toggles on Ctrl+K but not while the shortcuts dialog is open", async () => {
    await renderSearch();
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);

    onOpenChange.mockClear();
    await renderSearch(true);
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
      );
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
