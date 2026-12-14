import { describe, expect, it } from "vitest";
import {
  optionDisplayOrder,
  scoreQuizAttempt,
} from "@/components/quizzes/quiz-attempt";
import type { QuizQuestion } from "@/features/quizzes/contract";

function question(id: string, correctIndex: number): QuizQuestion {
  return {
    id,
    type: "multiple_choice",
    prompt: `Question ${id}`,
    options: ["A", "B", "C", "D"],
    correctIndex,
    explanation: "Because.",
  };
}

describe("optionDisplayOrder", () => {
  it("shows every option once, in the same order for the same attempt", () => {
    const order = optionDisplayOrder("q1", 5, "seed-1");

    expect([...order].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(optionDisplayOrder("q1", 5, "seed-1")).toEqual(order);
  });

  it("reshuffles across attempts", () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, attempt) =>
        optionDisplayOrder("q1", 4, `seed-${attempt}`).join(),
      ),
    );

    expect(orders.size).toBeGreaterThan(1);
  });
});

describe("scoreQuizAttempt", () => {
  it("counts unanswered questions as wrong", () => {
    const questions = [question("q1", 2), question("q2", 0), question("q3", 1)];

    expect(scoreQuizAttempt(questions, { q1: 2, q2: 3 }, {})).toEqual({
      points: 1,
      total: 3,
    });
  });

  it("gives half a point for a partly correct written answer and none for an ungraded one", () => {
    const questions = [
      written("w1"),
      written("w2"),
      written("w3"),
      question("q1", 0),
    ];

    expect(
      scoreQuizAttempt(
        questions,
        { w1: "Because…", w2: "Since…", w3: "Not checked yet", q1: 0 },
        {
          w1: {
            verdict: "correct",
            feedback: "",
            answer: "Because…",
            firstVerdict: "correct",
            tries: 1,
          },
          // Corrected after a hint: the first try is what scores.
          w2: {
            verdict: "correct",
            feedback: "",
            answer: "Since…",
            firstVerdict: "partial",
            tries: 2,
          },
        },
      ),
    ).toEqual({ points: 2.5, total: 4 });
  });
});

function written(id: string): QuizQuestion {
  return {
    id,
    type: "short_answer",
    prompt: `Why ${id}?`,
    modelAnswer: "Because.",
    keyPoints: ["The reason"],
    explanation: "Because.",
  };
}
