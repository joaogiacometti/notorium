import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { SoundEffectsProvider } from "@/components/audio/sound-effects-provider";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import type { QuizQuestion } from "@/features/quizzes/contract";
import type { QuizGrade } from "@/features/quizzes/grading-contract";

const { playStudySoundMock, unlockStudyAudioMock, grader } = vi.hoisted(() => ({
  playStudySoundMock: vi.fn(),
  unlockStudyAudioMock: vi.fn(),
  grader: {
    grades: [] as QuizGrade[],
  },
}));

vi.mock("@/lib/audio/study-sounds", () => ({
  playStudySound: playStudySoundMock,
  unlockStudyAudio: unlockStudyAudioMock,
}));

vi.mock("@/app/actions/sound-effects", () => ({
  updateUserSoundEffects: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@/app/actions/quizzes", () => ({
  removeQuizQuestion: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@/lib/read-api/quiz-grade", () => ({
  fetchQuizGrade: async () => {
    const grade = grader.grades.shift();
    if (!grade) throw new Error("No grade queued");
    return grade;
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function findButton(label: string): HTMLButtonElement {
  const match = Array.from(document.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No "${label}" button`);
  return match;
}

function findDialogButton(label: string): HTMLButtonElement {
  const dialog = document.querySelector('[role="dialog"]');
  const match = Array.from(dialog?.querySelectorAll("button") ?? []).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`No "${label}" dialog button`);
  return match;
}

function findOption(container: HTMLElement, text: string): HTMLButtonElement {
  const match = Array.from(
    container.querySelectorAll<HTMLButtonElement>("button[data-quiz-option]"),
  ).find((element) => element.textContent?.includes(text));
  if (!match) throw new Error(`No "${text}" option`);
  return match;
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("QuizPlayer sound cues", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    playStudySoundMock.mockReset();
    unlockStudyAudioMock.mockReset();
    grader.grades = [];
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function renderQuiz(
    questions: QuizQuestion[],
    soundEffectsEnabled = true,
  ) {
    const workspace = {
      registerContext: () => () => {},
      refreshContext: () => {},
    } as unknown as React.ContextType<typeof AssistantWorkspaceContext>;

    await act(async () => {
      root.render(
        <SoundEffectsProvider
          userId="user-1"
          initialEnabled={soundEffectsEnabled}
        >
          <AssistantWorkspaceContext.Provider value={workspace}>
            <QuizPlayer
              quiz={{ id: "quiz-1", title: "Biology", questions }}
              folderPath="Biology"
              initialSeed="seed-1"
            />
          </AssistantWorkspaceContext.Provider>
        </SoundEffectsProvider>,
      );
    });
  }

  it("plays correct, incorrect, and complete cues for multiple-choice checks", async () => {
    await renderQuiz([
      {
        id: "q1",
        type: "multiple_choice",
        prompt: "Pick alpha",
        options: ["alpha", "beta"],
        correctIndex: 0,
        explanation: "Alpha is right.",
      },
      {
        id: "q2",
        type: "multiple_choice",
        prompt: "Pick delta",
        options: ["gamma", "delta"],
        correctIndex: 1,
        explanation: "Delta is right.",
      },
    ]);

    await act(async () => {
      findOption(container, "alpha").click();
    });
    await act(async () => {
      findButton("Check").click();
    });
    expect(playStudySoundMock).toHaveBeenLastCalledWith("correct");

    await act(async () => {
      findButton("Next").click();
    });
    await act(async () => {
      findOption(container, "gamma").click();
    });
    await act(async () => {
      findButton("Check").click();
    });
    expect(playStudySoundMock).toHaveBeenLastCalledWith("incorrect");

    await act(async () => {
      findButton("Finish").click();
    });
    expect(playStudySoundMock.mock.calls.map(([sound]) => sound)).toEqual([
      "correct",
      "incorrect",
      "complete",
    ]);
  });

  it("unlocks audio and plays partial verdict for AI-graded writing, staying silent on Show answer", async () => {
    grader.grades.push({
      verdict: "partial",
      feedback: "Mention ATP.",
    });

    await renderQuiz([
      {
        id: "q1",
        type: "short_answer",
        prompt: "What do mitochondria do?",
        modelAnswer: "Produce ATP.",
        keyPoints: ["Produce ATP"],
        explanation: "Mitochondria produce ATP.",
      },
    ]);

    const textarea = container.querySelector("textarea");
    expect(textarea).not.toBeNull();
    await act(async () => {
      if (textarea) setTextareaValue(textarea, "Make energy");
    });

    await act(async () => {
      findButton("Check").click();
    });

    expect(unlockStudyAudioMock).toHaveBeenCalledTimes(1);
    expect(playStudySoundMock).toHaveBeenCalledWith("partial");

    playStudySoundMock.mockClear();
    await act(async () => {
      findButton("Show answer").click();
    });
    expect(playStudySoundMock).not.toHaveBeenCalled();
  });

  it("stays silent when finishing with zero answered questions", async () => {
    await renderQuiz([
      {
        id: "q1",
        type: "multiple_choice",
        prompt: "Pick alpha",
        options: ["alpha", "beta"],
        correctIndex: 0,
        explanation: "Alpha is right.",
      },
    ]);

    await act(async () => {
      findButton("Finish").click();
    });
    await act(async () => {
      findDialogButton("Finish").click();
    });
    expect(playStudySoundMock).not.toHaveBeenCalled();
  });

  it("stays silent on checks and completion when sound effects are muted", async () => {
    await renderQuiz(
      [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Pick alpha",
          options: ["alpha", "beta"],
          correctIndex: 0,
          explanation: "Alpha is right.",
        },
      ],
      false,
    );

    await act(async () => {
      findOption(container, "alpha").click();
    });
    await act(async () => {
      findButton("Check").click();
    });
    await act(async () => {
      findButton("Finish").click();
    });
    expect(playStudySoundMock).not.toHaveBeenCalled();
  });
});
