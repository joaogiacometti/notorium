import {
  chosenOption,
  isAnsweredCorrectly,
  optionDisplayOrder,
  type QuizAnswers,
  type QuizGrades,
  wrongOptionFeedback,
} from "@/components/quizzes/quiz-attempt";
import type { StudyContext } from "@/features/assistant/study-context";
import { STUDY_CONTEXT_MAX_CHARS } from "@/features/assistant/study-context";
import type {
  MultipleChoiceQuestion,
  QuizQuestion,
} from "@/features/quizzes/contract";

type QuizContext = Extract<StudyContext, { kind: "quiz" }>;

interface QuizContextSource {
  title: string;
  folderPath: string;
  questions: readonly QuizQuestion[];
  seed: string;
}

/**
 * The open question as the user sees it: its options numbered like the
 * screen and its keys, or, for a written answer, the try already graded and
 * its feedback. Deliberately without the answer key, model answer, key
 * points, or explanation, so the assistant cannot give the answer away
 * mid-quiz.
 *
 * @example buildQuizQuestionContext(quiz, 2, grades);
 */
export function buildQuizQuestionContext(
  quiz: QuizContextSource,
  index: number,
  grades: QuizGrades,
): QuizContext {
  const question = quiz.questions[index];
  const grade = question ? grades[question.id] : undefined;
  const content = question
    ? [
        `Question ${index + 1} of ${quiz.questions.length}`,
        question.prompt,
        ...(question.type === "multiple_choice"
          ? [displayedOptions(question, quiz.seed).join("\n")]
          : grade
            ? [
                `User's latest try (${grade.tries}): ${grade.answer}`,
                `Grader feedback: ${grade.feedback}`,
              ]
            : ["The user writes the answer."]),
      ].join("\n\n")
    : "";
  return bounded(quiz, "question", content);
}

/**
 * One checked question: its stem, the user's answer, the correct answer (or
 * model answer and grade), and the explanation—without revealing any other
 * question from the quiz.
 *
 * @example buildQuizCheckedQuestionContext(quiz, 0, answers, grades);
 */
export function buildQuizCheckedQuestionContext(
  quiz: QuizContextSource,
  index: number,
  answers: QuizAnswers,
  grades: QuizGrades,
): QuizContext {
  const question = quiz.questions[index];
  const content = question
    ? [
        `Question ${index + 1} of ${quiz.questions.length}`,
        question.prompt,
        ...revealedLines(question, answers, grades, quiz.seed),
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
  grades: QuizGrades,
): QuizContext {
  const numbered = quiz.questions.map((question, index) => ({
    question,
    number: index + 1,
  }));
  const ordered = [
    ...numbered.filter(
      ({ question }) => !isAnsweredCorrectly(question, answers, grades),
    ),
    ...numbered.filter(({ question }) =>
      isAnsweredCorrectly(question, answers, grades),
    ),
  ];
  const content = ordered
    .map(({ question, number }) =>
      [
        `Question ${number}: ${question.prompt}`,
        ...revealedLines(question, answers, grades, quiz.seed),
      ].join("\n"),
    )
    .join("\n\n");
  return bounded(quiz, "results", content);
}

// Everything about a question once its answer is revealed.
function revealedLines(
  question: QuizQuestion,
  answers: QuizAnswers,
  grades: QuizGrades,
  seed: string,
): string[] {
  if (question.type === "short_answer") {
    const grade = grades[question.id];
    return [
      `User's answer: ${grade?.answer ?? "(not checked)"}`,
      ...(grade
        ? [`Grade: ${grade.verdict}`, `Grader feedback: ${grade.feedback}`]
        : []),
      `Model answer: ${question.modelAnswer}`,
      `Explanation: ${question.explanation}`,
    ];
  }
  const chosen = chosenOption(question, answers);
  const mistake = wrongOptionFeedback(question, chosen);
  return [
    displayedOptions(question, seed).join("\n"),
    `User's answer: ${answerLabel(question, chosen, seed)}`,
    ...(mistake ? [`Why the user's answer is wrong: ${mistake}`] : []),
    `Correct answer: ${answerLabel(question, question.correctIndex, seed)}`,
    `Explanation: ${question.explanation}`,
  ];
}

function displayedOptions(
  question: MultipleChoiceQuestion,
  seed: string,
): string[] {
  return optionDisplayOrder(question.id, question.options.length, seed).map(
    (stored, display) => `${display + 1}) ${question.options[stored]}`,
  );
}

function answerLabel(
  question: MultipleChoiceQuestion,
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
