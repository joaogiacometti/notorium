import type { QuizQuestion } from "@/features/quizzes/contract";

/** Stored option index chosen per question id; unanswered ids are absent. */
export type QuizAnswers = Readonly<Record<string, number>>;

/** Question ids whose answer and explanation have been revealed. */
export type QuizChecked = Readonly<Record<string, true>>;

/**
 * The order an attempt shows a question's options in, as stored indexes.
 * Deterministic for a seed, so server and client render the same order;
 * each attempt gets a new seed, so a retake reshuffles.
 *
 * @example optionDisplayOrder("q1", 4, "attempt-seed"); // e.g. [2, 0, 3, 1]
 */
export function optionDisplayOrder(
  questionId: string,
  optionCount: number,
  seed: string,
): number[] {
  const random = seededRandom(`${seed}:${questionId}`);
  const order = Array.from({ length: optionCount }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap] ?? 0, order[index] ?? 0];
  }
  return order;
}

export function isAnsweredCorrectly(
  question: QuizQuestion,
  answers: QuizAnswers,
): boolean {
  return answers[question.id] === question.correctIndex;
}

/**
 * Correct answers out of every question; unanswered ones count as wrong.
 *
 * @example scoreQuizAttempt(questions, { q1: 2 }); // { correct: 1, total: 10 }
 */
export function scoreQuizAttempt(
  questions: readonly QuizQuestion[],
  answers: QuizAnswers,
): { correct: number; total: number } {
  return {
    correct: questions.filter((question) =>
      isAnsweredCorrectly(question, answers),
    ).length,
    total: questions.length,
  };
}

// cyrb53-style string hash feeding mulberry32: small, fast, and good enough
// to shuffle a handful of options.
function seededRandom(text: string): () => number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
