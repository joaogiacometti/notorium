import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import type { StudyContext } from "@/features/assistant/study-context";
import type { QuizQuestion } from "@/features/quizzes/contract";
import type {
  QuizGrade,
  QuizGradeInput,
} from "@/features/quizzes/grading-contract";
import { guardLeave } from "@/lib/navigation/use-leave-guard";

const removeQuizQuestion = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn() }));
// Answers the grading endpoint with queued grades, recording each request.
const grader = vi.hoisted(() => ({
  requests: [] as Array<QuizGradeInput>,
  grades: [] as QuizGrade[],
}));
vi.mock("@/app/actions/quizzes", () => ({ removeQuizQuestion }));
vi.mock("@/lib/read-api/quiz-grade", () => ({
  fetchQuizGrade: async (request: QuizGradeInput) => {
    grader.requests.push(request);
    const grade = grader.grades.shift();
    if (!grade) throw new Error("No grade queued");
    return grade;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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
    optionFeedback: ["Epsilon is the letter after delta.", ""],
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
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("scrollTo", vi.fn());
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    readContext = () => null;
    removeQuizQuestion.mockReset();
    router.push.mockReset();
    grader.requests = [];
    grader.grades = [];
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function renderPlayer(quizQuestions: QuizQuestion[] = questions) {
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
            quiz={{
              id: "quiz-1",
              title: "Greek letters",
              questions: quizQuestions,
            }}
            folderPath="Letters"
            initialSeed="seed-1"
          />
        </AssistantWorkspaceContext.Provider>,
      );
    });
  }

  it("shows Check disabled until chosen, checks inline, and scores at the end", async () => {
    await renderPlayer();

    expect(container.textContent).toContain("Question 1 of 2");
    expect(button("Check").disabled).toBe(true);
    expect(button("Skip")).toBeDefined();

    await act(async () => optionButton(container, "beta").click());
    expect(button("Check").disabled).toBe(false);
    // Before checking, the user can still change their selection.
    await act(async () => optionButton(container, "alpha").click());
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(container.textContent).not.toContain("Alpha is first.");

    await act(async () => button("Check").click());
    expect(container.textContent).toContain("Correct");
    expect(container.textContent).toContain("Alpha is first.");
    expect(optionButton(container, "alpha").disabled).toBe(true);
    // Checked questions lock against further clicks and number keys.
    await act(async () => optionButton(container, "beta").click());
    await act(async () => pressKey("2"));
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(
      container.querySelector('button[aria-label="Question 1, correct"]'),
    ).not.toBeNull();

    await act(async () => button("Next").click());
    expect(container.textContent).toContain("Question 2 of 2");
    await act(async () => optionButton(container, "epsilon").click());
    expect(container.textContent).not.toContain("letter after delta");
    await act(async () => button("Check").click());
    expect(container.textContent).toContain("Incorrect");
    expect(container.textContent).toContain("Delta was asked for.");
    // A wrong pick says what reasoning led there.
    expect(container.textContent).toContain(
      "Epsilon is the letter after delta.",
    );
    expect(
      container.querySelector('button[aria-label="Question 2, wrong"]'),
    ).not.toBeNull();

    await act(async () => button("Finish").click());
    expect(container.textContent).toContain("1 of 2 correct");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(container.textContent).toContain("Delta was asked for.");
    expect(container.textContent).toContain(
      "Epsilon is the letter after delta.",
    );

    // Results can filter down to missed questions while keeping question numbers.
    await act(async () => button("Missed (1)").click());
    expect(container.textContent).not.toContain("Pick alpha");
    expect(container.textContent).toContain("Pick delta");
    expect(
      container.querySelector('button[aria-label="Remove question 2"]'),
    ).not.toBeNull();
  });

  it("ignores Enter while unanswered, then checks and advances with Enter", async () => {
    await renderPlayer();

    await act(async () => pressKey("Enter"));
    expect(container.textContent).toContain("Question 1 of 2");
    expect(container.textContent).not.toContain("Alpha is first.");

    const alphaKey = optionButton(container, "alpha").textContent?.charAt(0);
    await act(async () => pressKey(alphaKey ?? ""));
    await act(async () => pressKey("Enter"));
    expect(container.textContent).toContain("Alpha is first.");
    expect(container.textContent).toContain("Question 1 of 2");

    await act(async () => pressKey("Enter"));
    expect(container.textContent).toContain("Question 2 of 2");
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
    await act(async () => pressKey("ArrowRight"));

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

    expect(
      container.querySelector('button[data-quiz-option][aria-pressed="true"]'),
    ).toBeNull();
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
    const followed = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", followed);
    container.append(link);

    await act(async () => link.click());
    expect(followed).toHaveBeenCalledOnce();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(router.push).not.toHaveBeenCalled();

    followed.mockClear();
    await act(async () => optionButton(container, "alpha").click());
    await act(async () => link.click());

    expect(followed).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      "Answers aren't saved, so leaving ends this attempt.",
    );
    await act(async () => dialogButton("Leave").click());
    expect(router.push).toHaveBeenCalledWith("/flashcards");
  });

  it("keeps unrevealed keys from the assistant until checked or finished", async () => {
    await renderPlayer();

    const beforeCheck = readContext();
    expect(beforeCheck).toMatchObject({ kind: "quiz", phase: "question" });
    expect(JSON.stringify(beforeCheck)).not.toContain("Alpha is first.");

    await act(async () => optionButton(container, "alpha").click());
    expect(readContext()).toMatchObject({ kind: "quiz", phase: "question" });
    expect(JSON.stringify(readContext())).not.toContain("Alpha is first.");

    await act(async () => button("Check").click());
    const afterCheck = readContext();
    expect(afterCheck).toMatchObject({ kind: "quiz", phase: "checked" });
    expect(JSON.stringify(afterCheck)).toContain("Alpha is first.");
    expect(JSON.stringify(afterCheck)).not.toContain("Delta was asked for.");

    await act(async () => button("Next").click());
    const nextUnchecked = readContext();
    expect(nextUnchecked).toMatchObject({ kind: "quiz", phase: "question" });
    expect(JSON.stringify(nextUnchecked)).not.toContain("Delta was asked for.");

    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Finish").click());

    const after = readContext();
    expect(after).toMatchObject({ kind: "quiz", phase: "results" });
    expect(JSON.stringify(after)).toContain("Delta was asked for.");
  });

  it("starts a fresh attempt on retake", async () => {
    await renderPlayer();
    await act(async () => optionButton(container, "alpha").click());
    await act(async () => button("Check").click());
    await act(async () => button("Next").click());
    await act(async () => button("Finish").click());
    await act(async () => dialogButton("Finish").click());

    await act(async () => button("Retake").click());

    expect(container.textContent).toContain("Question 1 of 2");
    expect(optionButton(container, "alpha").getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(optionButton(container, "alpha").disabled).toBe(false);
    expect(container.textContent).not.toContain("Alpha is first.");
  });

  it("practices only the missed questions, then can retake them all", async () => {
    await renderPlayer();
    await act(async () => optionButton(container, "alpha").click());
    await act(async () => button("Check").click());
    await act(async () => button("Next").click());
    await act(async () => optionButton(container, "epsilon").click());
    await act(async () => button("Check").click());
    await act(async () => button("Finish").click());
    expect(container.textContent).toContain("1 of 2 correct");

    await act(async () => button("Practice missed").click());
    expect(container.textContent).toContain("Practice round, question 1 of 1");
    expect(container.textContent).toContain("Pick delta");
    await act(async () => optionButton(container, "delta").click());
    await act(async () => button("Check").click());
    await act(async () => button("Finish").click());

    expect(container.textContent).toContain("1 of 1 correct");
    expect(container.textContent).toContain(
      "Practice round of missed questions",
    );
    expect(container.textContent).toContain(
      "one tricky question right this time",
    );
    expect(() => button("Practice missed")).toThrow();

    await act(async () => button("Retake all").click());
    expect(container.textContent).toContain("Question 1 of 2");
  });

  it("removes a question from the results once the server confirms", async () => {
    removeQuizQuestion.mockResolvedValue({ success: true, folderId: "f1" });
    await renderPlayer();
    await act(async () => button("Skip").click());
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
    expect(container.textContent).toContain("0 complete");

    await act(async () => optionButton(container, "delta").click());
    expect(
      container.querySelector('button[aria-label="Question 2, answered"]'),
    ).not.toBeNull();
    await act(async () => button("Check").click());
    expect(
      container.querySelector('button[aria-label="Question 2, correct"]'),
    ).not.toBeNull();

    expect(container.textContent).toContain("1 complete");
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

  describe("written answers", () => {
    const written: QuizQuestion = {
      id: "w1",
      type: "short_answer",
      prompt: "Why is alpha first?",
      modelAnswer: "MODEL-ANSWER: it begins the alphabet.",
      keyPoints: ["It begins the alphabet"],
      explanation: "Alpha is the first Greek letter.",
    };

    function answerBox() {
      const box = container.querySelector("textarea");
      if (!box) throw new Error("No answer box");
      return box;
    }

    async function write(text: string) {
      await act(async () => {
        const setValue = Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        )?.set;
        setValue?.call(answerBox(), text);
        answerBox().dispatchEvent(new Event("input", { bubbles: true }));
      });
    }

    it("keeps hinting until a try is correct, then scores the first try", async () => {
      await renderPlayer([written]);
      grader.grades = [
        { verdict: "incorrect", feedback: "Think about the alphabet." },
        { verdict: "partial", feedback: "Where does it sit in the alphabet?" },
        { verdict: "correct", feedback: "Right: it comes first." },
      ];

      expect(button("Check").disabled).toBe(true);
      await write("It is a number.");
      await act(async () => {
        answerBox().dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            ctrlKey: true,
            bubbles: true,
          }),
        );
      });

      expect(container.textContent).toContain("Think about the alphabet.");
      // The same text again would only spend another grade.
      expect(button("Check again").disabled).toBe(true);

      await write("It is a letter.");
      await act(async () => button("Check again").click());

      expect(container.textContent).toContain("try again");
      expect(container.textContent).toContain(
        "Where does it sit in the alphabet?",
      );
      expect(container.textContent).not.toContain("MODEL-ANSWER");
      expect(JSON.stringify(readContext())).not.toContain("MODEL-ANSWER");
      expect(answerBox().readOnly).toBe(false);

      await write("It begins the alphabet.");
      await act(async () => button("Check again").click());

      expect(
        grader.requests.map(({ answer, attempt, previousTries }) => [
          answer,
          attempt,
          previousTries?.length ?? 0,
        ]),
      ).toEqual([
        ["It is a number.", 1, 0],
        ["It is a letter.", 2, 1],
        ["It begins the alphabet.", 3, 2],
      ]);
      expect(grader.requests[1]?.previousTries).toEqual([
        {
          answer: "It is a number.",
          verdict: "incorrect",
          feedback: "Think about the alphabet.",
        },
      ]);
      expect(container.textContent).toContain("MODEL-ANSWER");
      expect(container.textContent).toContain("Right: it comes first.");
      expect(answerBox().readOnly).toBe(true);

      await act(async () => button("Finish").click());

      expect(container.textContent).toContain("0 of 1 correct");
      expect(container.textContent).toContain(
        "Scored on your first try: incorrect",
      );
    });

    it("counts a partly correct answer as half a point when the user shows the answer", async () => {
      await renderPlayer([written]);
      grader.grades = [{ verdict: "partial", feedback: "Almost." }];

      await write("It is early.");
      await act(async () => button("Check").click());
      await write("It is early, I think.");
      await act(async () => button("Show answer").click());

      expect(container.textContent).toContain("MODEL-ANSWER");
      // The locked box shows the graded text, which the feedback is about.
      expect(answerBox().value).toBe("It is early.");
      expect(grader.requests).toHaveLength(1);

      await act(async () => button("Finish").click());

      expect(container.textContent).toContain("½ of 1 correct");
      expect(container.textContent).toContain("It is early.");
    });

    it("keeps the answer when grading fails so the user can check again", async () => {
      await renderPlayer([written]);

      await write("It is first.");
      await act(async () => button("Check").click());

      expect(answerBox().value).toBe("It is first.");
      expect(answerBox().readOnly).toBe(false);
      expect(button("Check").disabled).toBe(false);
    });

    it("shows a live math preview while typing dollar-delimited LaTeX", async () => {
      await renderPlayer([written]);

      await write("Plain answer");
      expect(container.querySelector('[aria-label="Math preview"]')).toBeNull();

      await write("Slope is $2x$");
      expect(
        container.querySelector('[aria-label="Math preview"]'),
      ).not.toBeNull();
    });
  });
});
