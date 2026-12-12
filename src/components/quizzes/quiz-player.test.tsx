import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import type { StudyContext } from "@/features/assistant/study-context";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { guardLeave } from "@/lib/navigation/use-leave-guard";

const removeQuizQuestion = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/app/actions/quizzes", () => ({ removeQuizQuestion }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const questions: QuizQuestion[] = [
  {
    id: "q1",
    type: "multiple_choice",
    prompt: "Pick alpha",
    options: ["alpha", "beta", "gamma"],
    correctIndex: 0,
    explanation: "Alpha is first.",
  },
  {
    id: "q2",
    type: "multiple_choice",
    prompt: "Pick delta",
    options: ["epsilon", "delta"],
    correctIndex: 1,
    explanation: "Delta was asked for.",
  },
];

function optionButton(container: HTMLElement, text: string) {
  const match = Array.from(
    container.querySelectorAll<HTMLButtonElement>("button[data-quiz-option]"),
  ).find((element) => element.textContent?.includes(text));
  if (!match) throw new Error(`No "${text}" option`);
  return match;
}

function button(label: string) {
  const match = Array.from(document.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No "${label}" button`);
  return match;
}

function dialogButton(label: string) {
  const dialog = document.querySelector('[role="dialog"]');
  const match = Array.from(dialog?.querySelectorAll("button") ?? []).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No "${label}" dialog button`);
  return match;
}

function pressKey(key: string, init: KeyboardEventInit = {}) {
  window.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, ...init }),
  );
}

describe("QuizPlayer", () => {
  let container: HTMLDivElement;
  let root: Root;
  let readContext: () => StudyContext | null;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    readContext = () => null;
    removeQuizQuestion.mockReset();
    router.push.mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderPlayer() {
    const workspace = {
      registerContext: (get: () => StudyContext | null) => {
        readContext = get;
        return () => {};
      },
      refreshContext: () => {},
    } as unknown as React.ContextType<typeof AssistantWorkspaceContext>;
    await act(async () => {
      root.render(
        <AssistantWorkspaceContext.Provider value={workspace}>
          <QuizPlayer
            quiz={{ id: "quiz-1", title: "Greek letters", questions }}
            folderPath="Letters"
            initialSeed="seed-1"
          />
        </AssistantWorkspaceContext.Provider>,
      );
    });
  }

  it("takes the quiz one question at a time and scores it at the end", async () => {
    await renderPlayer();

    expect(container.textContent).toContain("Question 1 of 2");
    await act(async () => optionButton(container, "alpha").click());
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "true",
    );
    await act(async () => button("Next").click());
    expect(container.textContent).toContain("Question 2 of 2");
    await act(async () => optionButton(container, "epsilon").click());
    await act(async () => button("Finish").click());

    expect(container.textContent).toContain("1 of 2 correct");
    expect(container.textContent).toContain("Delta was asked for.");
  });

  it("chooses with number keys, moves with arrows, and asks before finishing with blanks", async () => {
    await renderPlayer();

    const alphaKey = optionButton(container, "alpha").textContent?.charAt(0);
    await act(async () => pressKey(alphaKey ?? ""));
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "true",
    );
    await act(async () => pressKey("ArrowRight"));
    expect(container.textContent).toContain("Question 2 of 2");
    await act(async () => pressKey("Enter"));

    expect(document.body.textContent).toContain(
      "1 question is unanswered and will count as wrong.",
    );
    await act(async () => dialogButton("Finish").click());
    expect(container.textContent).toContain("1 of 2 correct");
  });

  it("leaves the quiz alone while another dialog is open", async () => {
    await renderPlayer();
    const otherDialog = document.createElement("div");
    otherDialog.setAttribute("role", "dialog");
    document.body.append(otherDialog);

    await act(async () => pressKey("1"));
    await act(async () => pressKey(".", { ctrlKey: true }));

    expect(container.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(container.textContent).toContain("Question 1 of 2");
    otherDialog.remove();
  });

  it("moves on with Ctrl+. even while typing elsewhere", async () => {
    await renderPlayer();
    const field = document.createElement("textarea");
    document.body.append(field);
    field.focus();

    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "1", bubbles: true }),
      ),
    );
    expect(container.textContent).toContain("Question 1 of 2");
    await act(async () =>
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: ".",
          ctrlKey: true,
          bubbles: true,
        }),
      ),
    );

    expect(container.textContent).toContain("Question 2 of 2");
    field.remove();
  });

  it("asks before a link leaves an attempt with answers", async () => {
    await renderPlayer();
    const link = document.createElement("a");
    link.href = "/flashcards";
    link.textContent = "Flashcards";
    container.append(link);

    await act(async () => link.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(router.push).not.toHaveBeenCalled();

    await act(async () => optionButton(container, "alpha").click());
    const followed = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", followed);
    await act(async () => link.click());

    expect(followed).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      "Answers aren't saved, so leaving ends this attempt.",
    );
    await act(async () => dialogButton("Leave").click());
    expect(router.push).toHaveBeenCalledWith("/flashcards");
  });

  it("keeps the answer key from the assistant until the quiz is finished", async () => {
    await renderPlayer();

    const during = readContext();
    expect(during).toMatchObject({ kind: "quiz", phase: "question" });
    expect(JSON.stringify(during)).not.toContain("Alpha is first.");

    await act(async () => button("Next").click());
    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Finish").click());

    const after = readContext();
    expect(after).toMatchObject({ kind: "quiz", phase: "results" });
    expect(JSON.stringify(after)).toContain("Alpha is first.");
  });

  it("starts a fresh attempt on retake", async () => {
    await renderPlayer();
    await act(async () => optionButton(container, "alpha").click());
    await act(async () => button("Next").click());
    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Finish").click());

    await act(async () => button("Retake").click());

    expect(container.textContent).toContain("Question 1 of 2");
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("removes a question from the results once the server confirms", async () => {
    removeQuizQuestion.mockResolvedValue({ success: true, folderId: "f1" });
    await renderPlayer();
    await act(async () => button("Next").click());
    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Finish").click());

    const remove = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove question 2"]',
    );
    await act(async () => remove?.click());
    await act(async () => dialogButton("Remove").click());

    expect(removeQuizQuestion).toHaveBeenCalledWith({
      id: "quiz-1",
      questionId: "q2",
    });
    expect(container.textContent).not.toContain("Pick delta");
    expect(container.textContent).toContain("0 of 1 correct");
  });

  it("jumps directly to any question and returns to the first unanswered question when keeping going", async () => {
    await renderPlayer();

    const q2Nav = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Question 2, unanswered"]',
    );
    expect(q2Nav).not.toBeNull();
    await act(async () => q2Nav?.click());
    expect(container.textContent).toContain("Question 2 of 2");

    await act(async () => optionButton(container, "delta").click());
    expect(
      container.querySelector('button[aria-label="Question 2, answered"]'),
    ).not.toBeNull();

    // Finishing with Q1 still blank asks, and "Keep answering" jumps straight to Q1.
    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Keep answering").click());
    expect(container.textContent).toContain("Question 1 of 2");
  });

  it("defers guarded actions like moving the open quiz until the user confirms", async () => {
    await renderPlayer();
    const moveAction = vi.fn();

    // Without answers, guarded actions proceed immediately.
    await act(async () => guardLeave(moveAction));
    expect(moveAction).toHaveBeenCalledTimes(1);

    // With answers, keeping going cancels the move; confirming runs it.
    await act(async () => optionButton(container, "alpha").click());
    await act(async () => guardLeave(moveAction));
    expect(moveAction).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("Leave quiz");

    await act(async () => dialogButton("Keep answering").click());
    expect(moveAction).toHaveBeenCalledTimes(1);
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "true",
    );

    await act(async () => guardLeave(moveAction));
    await act(async () => dialogButton("Leave").click());
    expect(moveAction).toHaveBeenCalledTimes(2);
  });
});
