"use client";

import {
  hasInput,
  type QuizAnswers,
  type QuizChecked,
  type QuizGrades,
  questionOutcome,
} from "@/components/quizzes/quiz-attempt";
import { outcomeStyle } from "@/components/quizzes/quiz-outcome";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { cn } from "@/lib/utils";

interface QuizQuestionNavProps {
  questions: readonly QuizQuestion[];
  currentIndex: number;
  answers: QuizAnswers;
  grades: QuizGrades;
  checked: QuizChecked;
  onSelect: (index: number) => void;
}

/**
 * Compact numbered strip for jumping directly to any question (and spotting
 * unanswered or checked ones) during an attempt.
 *
 * @example
 * <QuizQuestionNav questions={questions} currentIndex={0} answers={answers} grades={grades} checked={checked} onSelect={goTo} />
 */
export function QuizQuestionNav({
  questions,
  currentIndex,
  answers,
  grades,
  checked,
  onSelect,
}: Readonly<QuizQuestionNavProps>) {
  if (questions.length <= 1) return null;

  return (
    <nav aria-label="Questions" className="flex flex-wrap gap-1">
      {questions.map((question, candidateIndex) => {
        const isCurrent = candidateIndex === currentIndex;
        // A graded first try already counts, so it shows its verdict.
        const isScored =
          Boolean(checked[question.id]) || grades[question.id] !== undefined;
        const isAnswered = hasInput(answers[question.id]);
        const outcome = outcomeStyle(
          questionOutcome(question, answers, grades),
        );
        const statusLabel = isScored
          ? outcome.status.toLowerCase()
          : isAnswered
            ? "answered"
            : "unanswered";

        return (
          <button
            key={question.id}
            type="button"
            aria-current={isCurrent ? "step" : undefined}
            aria-label={`Question ${candidateIndex + 1}, ${statusLabel}`}
            onClick={() => onSelect(candidateIndex)}
            className={cn(
              "flex size-8 items-center justify-center rounded-md border text-sm tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              isScored
                ? [
                    outcome.classes.border,
                    outcome.classes.bg,
                    outcome.classes.text,
                    outcome.classes.hover,
                    isCurrent
                      ? "font-semibold ring-2 ring-primary ring-offset-1 ring-offset-background"
                      : "font-medium",
                  ]
                : isCurrent
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : isAnswered
                    ? "border-border bg-muted font-medium text-foreground hover:border-muted-foreground"
                    : "border-border bg-transparent text-muted-foreground hover:bg-muted/50",
            )}
          >
            {candidateIndex + 1}
          </button>
        );
      })}
    </nav>
  );
}
