import { describe, expect, it } from "vitest";
import {
  buildQuizCheckedQuestionContext,
  buildQuizQuestionContext,
  buildQuizResultsContext,
} from "@/components/quizzes/quiz-study-context";
import {
  describeStudyContext,
  studyContextSchema,
} from "@/features/assistant/study-context";
import type { QuizQuestion } from "@/features/quizzes/contract";

const questions: QuizQuestion[] = [
  {
    id: "q1",
    type: "multiple_choice",
    prompt: "Which test proves convergence of $\\sum 1/n^2$?",
    options: ["p-series test", "Divergence test", "Ratio test is decisive"],
    correctIndex: 0,
    explanation: "SECRET-EXPLANATION-1",
    optionFeedback: ["", "SECRET-MISTAKE-DIVERGENCE", "SECRET-MISTAKE-RATIO"],
  },
  {
    id: "q2",
    type: "multiple_choice",
    prompt: "What is $\\int_0^1 2x\\,dx$?",
    options: ["1", "2", "0"],
    correctIndex: 0,
    explanation: "SECRET-EXPLANATION-2",
  },
];
const quiz = {
  title: "Series",
  folderPath: "Calculus::Exam 1",
  questions,
  seed: "s",
};

describe("quiz study context", () => {
  it("gives the assistant the open question and options without the answer key", () => {
    const context = buildQuizQuestionContext(quiz, 0, {});

    expect(studyContextSchema.safeParse(context).success).toBe(true);
    expect(context).toMatchObject({ kind: "quiz", phase: "question" });
    expect(context.content).toContain("Question 1 of 2");
    expect(context.content).toContain("p-series test");
    expect(context.content).toContain("Divergence test");
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("SECRET-EXPLANATION");
    expect(serialized).not.toContain("SECRET-MISTAKE");
    expect(serialized).not.toMatch(/correct/i);
    expect(serialized).not.toContain("What is");
  });

  it("includes only the checked question's key and explanation", () => {
    const context = buildQuizCheckedQuestionContext(quiz, 0, { q1: 1 }, {});

    expect(studyContextSchema.safeParse(context).success).toBe(true);
    expect(context).toMatchObject({ kind: "quiz", phase: "checked" });
    expect(describeStudyContext(context)).toBe(
      "Using quiz: Series · checked question",
    );
    expect(context.content).toContain("Question 1 of 2");
    expect(context.content).toContain("SECRET-EXPLANATION-1");
    expect(context.content).toMatch(/User's answer: [1-3]\) Divergence test/);
    expect(context.content).toMatch(/Correct answer: [1-3]\) p-series test/);
    expect(context.content).toContain("SECRET-MISTAKE-DIVERGENCE");
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("SECRET-MISTAKE-RATIO");
    expect(serialized).not.toContain("SECRET-EXPLANATION-2");
    expect(serialized).not.toContain("What is");
  });

  it("adds answers and explanations once the quiz is finished, misses first", () => {
    const context = buildQuizResultsContext(quiz, { q1: 0, q2: 1 }, {});

    expect(studyContextSchema.safeParse(context).success).toBe(true);
    expect(context.phase).toBe("results");
    expect(context.content.indexOf("Question 2:")).toBeLessThan(
      context.content.indexOf("Question 1:"),
    );
    expect(context.content).toContain("SECRET-EXPLANATION-2");
    expect(context.content).toMatch(/User's answer: [1-3]\) 2/);
    expect(context.content).toMatch(/Correct answer: [1-3]\) 1/);
  });

  it("gives a written question and its graded first try, never the model answer or key points", () => {
    const writtenQuiz = {
      ...quiz,
      questions: [
        {
          id: "w1",
          type: "short_answer" as const,
          prompt: "Why does $\\sum 1/n^2$ converge?",
          modelAnswer: "SECRET-MODEL-ANSWER",
          keyPoints: ["SECRET-KEY-POINT"],
          explanation: "SECRET-EXPLANATION-W",
        },
      ],
    };
    const grade = {
      verdict: "partial" as const,
      feedback: "What does p need to be?",
      answer: "It is a p-series.",
      firstVerdict: "partial" as const,
      tries: 1,
    };

    const open = buildQuizQuestionContext(writtenQuiz, 0, { w1: grade });
    expect(studyContextSchema.safeParse(open).success).toBe(true);
    expect(open.content).toContain("It is a p-series.");
    expect(open.content).toContain("What does p need to be?");
    expect(JSON.stringify(open)).not.toMatch(/SECRET/);

    const checked = buildQuizCheckedQuestionContext(
      writtenQuiz,
      0,
      { w1: grade.answer },
      { w1: grade },
    );
    expect(checked.content).toContain("SECRET-MODEL-ANSWER");
    expect(checked.content).toContain("SECRET-EXPLANATION-W");
    expect(checked.content).toContain("partial");
  });
});
