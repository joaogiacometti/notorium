import {
  isAnsweredCorrectly,
  optionDisplayOrder,
  type QuizAnswers,
} from "@/components/quizzes/quiz-attempt";
import type { StudyContext } from "@/features/assistant/study-context";
import { STUDY_CONTEXT_MAX_CHARS } from "@/features/assistant/study-context";
import type { QuizQuestion } from "@/features/quizzes/contract";

type QuizContext = Extract<StudyContext, { kind: "quiz" }>;

interface QuizContextSource {
  title: string;
  folderPath: string;
  questions: readonly QuizQuestion[];
  seed: string;
}

/**
 * The open question and its options as the user sees them, numbered like
 * the screen and its keys. Deliberately
 * without the answer key or explanation, so the assistant cannot give the
 * answer away mid-quiz.
 *
 * @example buildQuizQuestionContext(quiz, 2);
 */
export function buildQuizQuestionContext(
  quiz: QuizContextSource,
  index: number,
): QuizContext {
  const question = quiz.questions[index];
  const content = question
    ? [
        `Question ${index + 1} of ${quiz.questions.length}`,
        question.prompt,
        displayedOptions(question, quiz.seed).join("\n"),
      ].join("\n\n")
    : "";
  return bounded(quiz, "question", content);
}

/**
 * One checked question: its stem, displayed options, the user's answer, the
 * correct answer, and the explanation—without revealing any other question
 * from the quiz.
 *
 * @example buildQuizCheckedQuestionContext(quiz, 0, 1);
 */
export function buildQuizCheckedQuestionContext(
  quiz: QuizContextSource,
  index: number,
  chosen: number | undefined,
): QuizContext {
  const question = quiz.questions[index];
  const content = question
    ? [
        `Question ${index + 1} of ${quiz.questions.length}`,
        question.prompt,
        displayedOptions(question, quiz.seed).join("\n"),
        `User's answer: ${answerLabel(question, chosen, quiz.seed)}`,
        `Correct answer: ${answerLabel(question, question.correctIndex, quiz.seed)}`,
        `Explanation: ${question.explanation}`,
      ].join("\n\n")
    : "";
  return bounded(quiz, "checked", content);
}

/**
 * The finished attempt: each question with the user's answer, the correct
 * one, and the explanation. Missed questions come first, so a long quiz
 * keeps them when the context is cut.
 *
 * @example buildQuizResultsContext(quiz, answers);
 */
export function buildQuizResultsContext(
  quiz: QuizContextSource,
  answers: QuizAnswers,
): QuizContext {
  const numbered = quiz.questions.map((question, index) => ({
    question,
    number: index + 1,
  }));
  const ordered = [
    ...numbered.filter(
      ({ question }) => !isAnsweredCorrectly(question, answers),
    ),
    ...numbered.filter(({ question }) =>
      isAnsweredCorrectly(question, answers),
    ),
  ];
  const content = ordered
    .map(({ question, number }) =>
      [
        `Question ${number}: ${question.prompt}`,
        displayedOptions(question, quiz.seed).join("\n"),
        `User's answer: ${answerLabel(question, answers[question.id], quiz.seed)}`,
        `Correct answer: ${answerLabel(question, question.correctIndex, quiz.seed)}`,
        `Explanation: ${question.explanation}`,
      ].join("\n"),
    )
    .join("\n\n");
  return bounded(quiz, "results", content);
}

function displayedOptions(question: QuizQuestion, seed: string): string[] {
  return optionDisplayOrder(question.id, question.options.length, seed).map(
    (stored, display) => `${display + 1}) ${question.options[stored]}`,
  );
}

function answerLabel(
  question: QuizQuestion,
  stored: number | undefined,
  seed: string,
): string {
  if (stored === undefined) return "(no answer)";
  const display = optionDisplayOrder(
    question.id,
    question.options.length,
    seed,
  ).indexOf(stored);
  return `${display + 1}) ${question.options[stored]}`;
}

function bounded(
  quiz: QuizContextSource,
  phase: QuizContext["phase"],
  content: string,
): QuizContext {
  return {
    kind: "quiz",
    title: quiz.title,
    folderPath: quiz.folderPath,
    content: content.slice(0, STUDY_CONTEXT_MAX_CHARS),
    partial: content.length > STUDY_CONTEXT_MAX_CHARS,
    phase,
  };
}
