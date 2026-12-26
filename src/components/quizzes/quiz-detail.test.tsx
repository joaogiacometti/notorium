import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { QuizDetail } from "@/components/quizzes/quiz-detail";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { waitForReact } from "@/test/wait-for-react";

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
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    deleteQuizMock.mockReset();
    renameQuizMock.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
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

  async function openDialog(label: string) {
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
    await act(async () => item.click());
    await waitForReact(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
    );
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
    await openDialog("Rename");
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

    await waitForReact(() => expect(router.refresh).toHaveBeenCalled());
    expect(renameQuizMock).toHaveBeenCalledWith({
      id: "quiz-1",
      title: "Updated title",
    });
  });

  it("deletes the quiz mid-attempt and leaves without tripping the leave guard", async () => {
    deleteQuizMock.mockResolvedValue({ success: true, folderId: "f1" });
    await renderDetail();

    // Answering activates useLeaveGuard on QuizPlayer.
    const option = container.querySelector<HTMLButtonElement>(
      "button[data-quiz-option]",
    );
    await act(async () => option?.click());

    await openDialog("Delete");
    const confirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ).find((button) => button.textContent?.trim() === "Delete");
    await act(async () => confirm?.click());

    await waitForReact(() => expect(router.push).toHaveBeenCalledWith("/home"));
    expect(deleteQuizMock).toHaveBeenCalledWith({ id: "quiz-1" });
    expect(document.body.textContent).not.toContain("Leave quiz");
  });
});
