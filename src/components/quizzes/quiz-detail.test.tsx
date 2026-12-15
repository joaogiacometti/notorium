import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { QuizDetail } from "@/components/quizzes/quiz-detail";
import type { QuizQuestion } from "@/features/quizzes/contract";

const { deleteQuizMock, renameQuizMock, router } = vi.hoisted(() => ({
  deleteQuizMock: vi.fn(),
  renameQuizMock: vi.fn(),
  router: { push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("@/app/actions/quizzes", () => ({
  deleteQuiz: (input: unknown) => deleteQuizMock(input),
  renameQuiz: (input: unknown) => renameQuizMock(input),
  removeQuizQuestion: vi.fn(),
}));
vi.mock("@/app/actions/files", () => ({}));
vi.mock("@/app/actions/notes", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/read-api/quiz-grade", () => ({ fetchQuizGrade: vi.fn() }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const questions: QuizQuestion[] = [
  {
    id: "q1",
    type: "multiple_choice",
    prompt: "Pick alpha",
    options: ["alpha", "beta"],
    correctIndex: 0,
    explanation: "Alpha is first.",
  },
];

describe("QuizDetail", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    deleteQuizMock.mockReset();
    renameQuizMock.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderDetail() {
    const workspace = {
      open: false,
      setOpen: () => {},
      registerContext: () => () => {},
      refreshContext: () => {},
      registerInlineLauncher: () => () => {},
    } as unknown as React.ContextType<typeof AssistantWorkspaceContext>;
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <AssistantWorkspaceContext.Provider value={workspace}>
            <QuizDetail
              quiz={{
                id: "quiz-1",
                folderId: "f1",
                title: "Greek letters",
                questions,
              }}
              folderPath="Letters"
              initialSeed="seed-1"
            />
          </AssistantWorkspaceContext.Provider>
        </QueryClientProvider>,
      );
    });
  }

  async function openMenuAndSelect(label: string) {
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open quiz actions"]',
    );
    if (!trigger) throw new Error("No quiz actions trigger");
    await act(async () => {
      trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    const item = Array.from(
      document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((element) => element.textContent?.trim() === label);
    if (!item) throw new Error(`No "${label}" menu item`);
    await act(async () => {
      item.click();
    });
  }

  it("renders the quiz title once in the top bar without duplicating it in the body", async () => {
    await renderDetail();

    const headings = container.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("Greek letters");
    expect(
      container.querySelectorAll('nav[aria-label="Breadcrumb"] h1'),
    ).toHaveLength(1);
  });

  it("renames the quiz from its page actions menu", async () => {
    renameQuizMock.mockResolvedValue({ success: true, folderId: "f1" });
    await renderDetail();
    await openMenuAndSelect("Rename");

    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
    );
    const input = document.querySelector<HTMLInputElement>(
      '[role="dialog"] input',
    );
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      if (input) {
        setValue?.call(input, "Updated title");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    const save = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((button) => button.textContent?.trim() === "Save title");
    await act(async () => save?.click());

    await vi.waitFor(() =>
      expect(renameQuizMock).toHaveBeenCalledWith({
        id: "quiz-1",
        title: "Updated title",
      }),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("deletes the quiz mid-attempt and leaves without tripping the leave guard", async () => {
    deleteQuizMock.mockResolvedValue({ success: true, folderId: "f1" });
    await renderDetail();

    // Answering activates useLeaveGuard on QuizPlayer.
    const option = container.querySelector<HTMLButtonElement>(
      "button[data-quiz-option]",
    );
    await act(async () => option?.click());

    await openMenuAndSelect("Delete");
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
    );
    const confirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((button) => button.textContent?.trim() === "Delete");
    await act(async () => confirm?.click());

    await vi.waitFor(() =>
      expect(deleteQuizMock).toHaveBeenCalledWith({ id: "quiz-1" }),
    );
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/home"));
    expect(document.body.textContent).not.toContain("Leave quiz");
  });
});
