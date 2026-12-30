import type {
  MultipleChoiceQuestion,
  QuizQuestion,
  QuizVerdict,
} from "@/features/quizzes/contract";
import type {
  QuizGrade,
  QuizPreviousTry,
} from "@/features/quizzes/grading-contract";

/**
 * Per question id: the stored option index chosen, or the text written so
 * far; unanswered ids are absent.
 */
export type QuizAnswers = Readonly<Record<string, number | string>>;

/**
 * A written answer's latest grade with the text it judged and prior tries
 * so later hints advance without repeating earlier feedback. Tries go on
 * until one is correct or the user shows the answer; the first try's verdict
 * is what scores.
 */
export interface QuizAnswerGrade extends QuizGrade {
  answer: string;
  firstVerdict: QuizVerdict;
  tries: number;
  history?: readonly QuizPreviousTry[];
}

/** The latest grade of each written answer, by question id. */
export type QuizGrades = Readonly<Record<string, QuizAnswerGrade>>;

/**
 * Question ids whose answer was revealed on request: a checked option, or a
 * written answer the user gave up on. A correct written try also closes its
 * question.
 */
export type QuizChecked = Readonly<Record<string, true>>;

/** Where a question stands: its verdict, or unanswered until scored. */
export type QuizOutcome = QuizVerdict | "unanswered";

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

/** The stored option index chosen for a multiple-choice question, if any. */
export function chosenOption(
  question: QuizQuestion,
  answers: QuizAnswers,
): number | undefined {
  const answer = answers[question.id];
  return question.type === "multiple_choice" && typeof answer === "number"
    ? answer
    : undefined;
}

/**
 * Why a chosen wrong option is wrong, when the quiz has it; nothing for the
 * key or an unanswered question.
 *
 * @example wrongOptionFeedback(question, 2); // "Adding the rates instead of…"
 */
export function wrongOptionFeedback(
  question: MultipleChoiceQuestion,
  stored: number | undefined,
): string | undefined {
  if (stored === undefined || stored === question.correctIndex) return;
  return question.optionFeedback?.[stored] || undefined;
}

/** Whether an answer has content: a chosen option or non-blank text. */
export function hasInput(answer: number | string | undefined): boolean {
  return typeof answer === "string"
    ? answer.trim() !== ""
    : answer !== undefined;
}

/** Whether a question's answer key or model answer is revealed. */
export function isQuestionClosed(
  question: QuizQuestion,
  checked: QuizChecked,
  grades: QuizGrades,
): boolean {
  return (
    Boolean(checked[question.id]) ||
    (question.type === "short_answer" &&
      grades[question.id]?.verdict === "correct")
  );
}

/**
 * How a question scores: a chosen option against the key, or a written
 * answer by its first try, since later tries follow hints. Ungraded writing
 * is unanswered.
 *
 * @example questionOutcome(question, answers, grades); // "partial"
 */
export function questionOutcome(
  question: QuizQuestion,
  answers: QuizAnswers,
  grades: QuizGrades,
): QuizOutcome {
  if (question.type === "short_answer") {
    return grades[question.id]?.firstVerdict ?? "unanswered";
  }
  const chosen = chosenOption(question, answers);
  if (chosen === undefined) return "unanswered";
  return chosen === question.correctIndex ? "correct" : "incorrect";
}

const OUTCOME_CREDIT: Record<QuizOutcome, number> = {
  correct: 1,
  partial: 0.5,
  incorrect: 0,
  unanswered: 0,
};

export function isAnsweredCorrectly(
  question: QuizQuestion,
  answers: QuizAnswers,
  grades: QuizGrades,
): boolean {
  return questionOutcome(question, answers, grades) === "correct";
}

/**
 * Points earned out of every question: 1 for a correct answer, half for a
 * partly correct written one; unanswered ones count as wrong.
 *
 * @example scoreQuizAttempt(questions, { q1: 2 }, {}); // { points: 1, total: 10 }
 */
export function scoreQuizAttempt(
  questions: readonly QuizQuestion[],
  answers: QuizAnswers,
  grades: QuizGrades,
): { points: number; total: number } {
  return {
    points: questions.reduce(
      (total, question) =>
        total + OUTCOME_CREDIT[questionOutcome(question, answers, grades)],
      0,
    ),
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
