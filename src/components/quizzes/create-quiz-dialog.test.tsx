import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFolderBusyLabel } from "@/components/folders/tree/folder-busy-store";
import { CreateQuizDialog } from "@/components/quizzes/create-quiz-dialog";
import type { GenerateQuizResult } from "@/features/quizzes/types";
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

vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/read-api/quizzes", () => ({
  fetchQuizSources: async () => ({
    notes: [
      { id: "n1", title: "Limits", subPath: "", chars: 100 },
      { id: "n2", title: "Series", subPath: "P1", chars: 200 },
    ],
    pdfs: [{ id: "p1", title: "Lecture 3", subPath: "", url: "/files/p1" }],
  }),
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
        title: undefined,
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
});
