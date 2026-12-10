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

    expect(scoreQuizAttempt(questions, { q1: 2, q2: 3 })).toEqual({
      correct: 1,
      total: 3,
    });
  });
});
