import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFolderBusyLabel } from "@/components/folders/tree/folder-busy-store";
import { CreateQuizDialog } from "@/components/quizzes/create-quiz-dialog";
import { GlobalSearchProvider } from "@/components/shared/global-search-context";
import type { GenerateQuizResult } from "@/features/quizzes/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";

const generation = vi.hoisted(() => ({
  requests: [] as unknown[],
  resolve: null as ((result: GenerateQuizResult) => void) | null,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const pdfReads = vi.hoisted(() => ({
  urls: [] as string[],
  resolve: null as ((text: string) => void) | null,
}));

const sourcesFixture = vi.hoisted(() => ({
  current: {
    notes: [
      { id: "n1", title: "Limits", subPath: "", chars: 100 },
      { id: "n2", title: "Series", subPath: "P1", chars: 200 },
    ],
    pdfs: [{ id: "p1", title: "Lecture 3", subPath: "", url: "/files/p1" }],
  },
  requestedFolders: [] as string[],
  /** When set, a read waits until the test calls `release`. */
  hold: false,
  release: null as (() => void) | null,
}));

vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/read-api/quizzes", () => ({
  fetchQuizSources: async (folderId: string) => {
    sourcesFixture.requestedFolders.push(folderId);
    if (sourcesFixture.hold) {
      await new Promise<void>((resolve) => {
        sourcesFixture.release = resolve;
      });
    }
    return sourcesFixture.current;
  },
}));
// pdf.js does not run in jsdom: a named fake reads a PDF when the test says.
vi.mock("@/components/pdfs/pdf-document-text", () => ({
  extractPdfText: (url: string) => {
    pdfReads.urls.push(url);
    return new Promise<string>((resolve) => {
      pdfReads.resolve = resolve;
    });
  },
}));
vi.mock("@/components/quizzes/request-quiz-generation", () => ({
  requestQuizGeneration: (request: unknown) => {
    generation.requests.push(request);
    return new Promise<GenerateQuizResult>((resolve) => {
      generation.resolve = resolve;
    });
  },
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function GeneratingProbe() {
  return <span data-probe>{useFolderBusyLabel("f1") ? "busy" : "idle"}</span>;
}

/** A picker toggle, found by its label above the hint. */
function toggle(label: string) {
  const match = Array.from(
    document.querySelectorAll("button[aria-pressed]"),
  ).find((element) => element.firstElementChild?.textContent === label);
  if (!(match instanceof HTMLButtonElement))
    throw new Error(`No "${label}" toggle`);
  return match;
}

function button(label: string) {
  const match = Array.from(document.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No "${label}" button`);
  return match;
}

function checkbox(label: string) {
  const row = Array.from(document.querySelectorAll("label")).find((element) =>
    element.textContent?.includes(label),
  );
  const box = row?.querySelector<HTMLButtonElement>("[role=checkbox]");
  if (!box) throw new Error(`No "${label}" checkbox`);
  return box;
}

async function settle() {
  for (let tick = 0; tick < 5; tick++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe("CreateQuizDialog", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onClose = vi.fn();

  beforeEach(async () => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    sourcesFixture.current = {
      notes: [
        { id: "n1", title: "Limits", subPath: "", chars: 100 },
        { id: "n2", title: "Series", subPath: "P1", chars: 200 },
      ],
      pdfs: [{ id: "p1", title: "Lecture 3", subPath: "", url: "/files/p1" }],
    };
    sourcesFixture.requestedFolders = [];
    sourcesFixture.hold = false;
    sourcesFixture.release = null;
    generation.requests = [];
    pdfReads.urls = [];
    pdfReads.resolve = null;
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    const queryClient = new QueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <GeneratingProbe />
          <CreateQuizDialog folderId="f1" onClose={onClose} />
        </QueryClientProvider>,
      );
    });
    await vi.waitFor(() => button("Generate quiz"));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function probe() {
    return container.querySelector("[data-probe]")?.textContent;
  }

  it("sends the question format the student picks", async () => {
    const choice = toggle("Multiple choice");
    expect(toggle("Auto").getAttribute("aria-pressed")).toBe("true");

    await act(async () => choice.click());
    expect(choice.getAttribute("aria-pressed")).toBe("true");
    expect(toggle("Auto").getAttribute("aria-pressed")).toBe("false");
    await act(async () => button("Generate quiz").click());

    expect(generation.requests[0]).toMatchObject({
      format: "multiple_choice",
    });
    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f1" }),
    );
    await settle();
  });

  it("closes on generate and shows the folder busy until the quiz is saved", async () => {
    expect(document.body.textContent).toContain("Series");
    expect(document.body.textContent).toContain("P1");

    await act(async () => button("Generate quiz").click());

    expect(onClose).toHaveBeenCalled();
    expect(generation.requests).toEqual([
      {
        folderId: "f1",
        noteIds: ["n1", "n2"],
        pdfs: [],
        length: "medium",
        format: "auto",
      },
    ]);
    expect(probe()).toBe("busy");

    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f1" }),
    );
    await settle();

    expect(probe()).toBe("idle");
    expect(router.refresh).toHaveBeenCalled();
    const [, options] = toast.success.mock.calls[0] ?? [];
    options.action.onClick();
    expect(router.push).toHaveBeenCalledWith(
      "/folders/f1/documents/quizzes/q1",
    );
  });

  it("reads a PDF only once checked and sends its text", async () => {
    expect(pdfReads.urls).toEqual([]);

    await act(async () => checkbox("Lecture 3").click());
    await vi.waitFor(() => expect(pdfReads.urls).toHaveLength(1));

    expect(pdfReads.urls).toEqual(["/files/p1"]);
    expect(document.body.textContent).toContain("Reading PDFs…");
    expect(button("Generate quiz").disabled).toBe(true);

    await act(async () => pdfReads.resolve?.("The chain rule."));
    await vi.waitFor(() =>
      expect(button("Generate quiz").disabled).toBe(false),
    );
    await act(async () => button("Generate quiz").click());

    expect(generation.requests[0]).toMatchObject({
      noteIds: ["n1", "n2"],
      pdfs: [{ id: "p1", text: "The chain rule." }],
    });
    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f1" }),
    );
    await settle();
  });

  it("keeps generate off for a PDF without selectable text", async () => {
    await act(async () => checkbox("Lecture 3").click());
    await vi.waitFor(() => expect(pdfReads.resolve).not.toBeNull());
    await act(async () => pdfReads.resolve?.(""));
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("No selectable text"),
    );

    expect(document.body.textContent).toContain("No selectable text");
    expect(button("Generate quiz").disabled).toBe(true);
  });

  it("names a PDF too long for any quiz instead of asking to clear others", async () => {
    await act(async () => checkbox("Lecture 3").click());
    await vi.waitFor(() => expect(pdfReads.resolve).not.toBeNull());
    await act(async () =>
      pdfReads.resolve?.("x".repeat(LIMITS.quizMaterialMaxChars + 1)),
    );
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("Too long for one quiz"),
    );
    expect(button("Generate quiz").disabled).toBe(true);
  });

  it("offers to retry the same choices when generation fails", async () => {
    await act(async () => button("Generate quiz").click());
    await act(async () =>
      generation.resolve?.({
        success: false,
        errorCode: "quizzes.generationFailed",
      } as GenerateQuizResult),
    );
    await settle();

    expect(probe()).toBe("idle");
    const [, options] = toast.error.mock.calls[0] ?? [];
    await act(async () => options.action.onClick());

    expect(generation.requests).toHaveLength(2);
    expect(generation.requests[1]).toEqual(generation.requests[0]);
    expect(probe()).toBe("busy");
    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f1" }),
    );
    await settle();
  });

  it("refreshes the folder instead of retrying when the connection drops", async () => {
    await act(async () => button("Generate quiz").click());
    await act(async () =>
      generation.resolve?.({
        success: false,
        errorCode: "common.generic",
      } as GenerateQuizResult),
    );
    await settle();

    const [, options] = toast.error.mock.calls[0] ?? [];
    expect(options.action).toBeUndefined();
    expect(router.refresh).toHaveBeenCalled();
    expect(generation.requests).toHaveLength(1);
  });

  it("opens on the cached material and folds in the fresh list when it arrives", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(quizSourcesQuery("f2").queryKey, {
      notes: [
        { id: "n1", title: "Limits", subPath: "", chars: 100 },
        { id: "n2", title: "Series", subPath: "", chars: 200 },
      ],
      pdfs: [],
    });
    sourcesFixture.current = {
      notes: [
        { id: "n2", title: "Series", subPath: "", chars: 200 },
        { id: "n3", title: "Vectors", subPath: "", chars: 300 },
        { id: "n4", title: "Matrices", subPath: "", chars: 400 },
      ],
      pdfs: [],
    };
    sourcesFixture.hold = true;
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <CreateQuizDialog folderId="f2" onClose={onClose} />
        </QueryClientProvider>,
      );
    });

    // Usable before the fresh read lands.
    expect(sourcesFixture.requestedFolders).toContain("f2");
    expect(button("Generate quiz").disabled).toBe(false);

    expect(document.body.textContent).toContain("All 2 notes selected");

    await act(async () => sourcesFixture.release?.());
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("All 3 notes selected"),
    );
    await act(async () => button("Generate quiz").click());

    // The deleted note drops out and the new ones join, as in a fresh form.
    expect(generation.requests.at(-1)).toMatchObject({
      folderId: "f2",
      noteIds: ["n2", "n3", "n4"],
    });
    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f2" }),
    );
    await settle();
  });

  it("can start a note in an empty quiz folder without losing its scope", async () => {
    sourcesFixture.current = { notes: [], pdfs: [] };
    const openCreate = vi.fn();
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <GlobalSearchProvider value={{ openCreate, openSearch: vi.fn() }}>
            <CreateQuizDialog folderId="empty" onClose={onClose} />
          </GlobalSearchProvider>
        </QueryClientProvider>,
      ),
    );
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("Create note"),
    );
    await act(async () => button("Create note").click());
    expect(onClose).toHaveBeenCalledOnce();
    expect(openCreate).toHaveBeenCalledWith("note", "empty");
  });

  it("blocks generation and explains when only blank notes are selected", async () => {
    sourcesFixture.current = {
      notes: [{ id: "n-blank", title: "Draft", subPath: "", chars: 0 }],
      pdfs: [],
    };
    const queryClient = new QueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <CreateQuizDialog folderId="f-blank" onClose={onClose} />
        </QueryClientProvider>,
      );
    });
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        "Selected notes have no text",
      ),
    );

    expect(document.body.textContent).toContain("Empty");
    expect(button("Generate quiz").disabled).toBe(true);
  });

  it("explains when more than the maximum number of PDFs are selected", async () => {
    const pdfCount = LIMITS.quizSourcePdfsMax + 1;
    sourcesFixture.current = {
      notes: [],
      pdfs: Array.from({ length: pdfCount }, (_, index) => ({
        id: `p-${index + 1}`,
        title: `Doc ${index + 1}`,
        subPath: "",
        url: `/files/p-${index + 1}`,
      })),
    };
    const queryClient = new QueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <CreateQuizDialog folderId="f-many" onClose={onClose} />
        </QueryClientProvider>,
      );
    });
    await vi.waitFor(() => checkbox("Doc 1"));

    for (let index = 1; index <= pdfCount; index++) {
      await act(async () => checkbox(`Doc ${index}`).click());
    }

    expect(document.body.textContent).toContain(
      `Select at most ${LIMITS.quizSourcePdfsMax} PDFs`,
    );
    expect(button("Generate quiz").disabled).toBe(true);
  });

  it("lets the user pick a folder when opened from global search", async () => {
    sourcesFixture.requestedFolders = [];
    const folders = [
      {
        id: "f2",
        name: "Biology",
        path: "Biology",
        parentFolderId: null,
        userId: "u1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    const queryClient = new QueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <CreateQuizDialog folders={folders} open onClose={onClose} />
        </QueryClientProvider>,
      );
    });

    expect(document.body.textContent).toContain(
      "Choose a folder to pick material from.",
    );
    expect(sourcesFixture.requestedFolders).toEqual([]);

    const trigger = document.getElementById("quiz-folder");
    await act(async () => trigger?.click());
    const option = Array.from(document.querySelectorAll("[cmdk-item]")).find(
      (element) => element.textContent?.includes("Biology"),
    );
    await act(async () =>
      option?.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    );

    await vi.waitFor(() =>
      expect(sourcesFixture.requestedFolders).toEqual(["f2"]),
    );
    await vi.waitFor(() => button("Generate quiz"));
    expect(document.body.textContent).toContain("Limits");
  });

  it("selects all material and hides the list when Use all is toggled on", async () => {
    const toggle = document.getElementById("quiz-use-all");
    expect(toggle).not.toBeNull();
    expect(document.body.textContent).toContain("Series");

    await act(async () => toggle?.click());
    await vi.waitFor(() => expect(pdfReads.urls).toEqual(["/files/p1"]));

    expect(document.body.textContent).toContain(
      "All 2 notes and 1 PDF selected",
    );
    expect(document.body.textContent).not.toContain("Series");
    expect(button("Generate quiz").disabled).toBe(true);

    await act(async () => pdfReads.resolve?.("The chain rule."));
    await vi.waitFor(() =>
      expect(button("Generate quiz").disabled).toBe(false),
    );
    await act(async () => button("Generate quiz").click());

    expect(generation.requests[0]).toEqual({
      folderId: "f1",
      noteIds: ["n1", "n2"],
      pdfs: [{ id: "p1", text: "The chain rule." }],
      length: "medium",
      format: "auto",
    });
    await act(async () =>
      generation.resolve?.({ success: true, quizId: "q1", folderId: "f1" }),
    );
    await settle();
  });
});
