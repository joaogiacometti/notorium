"use client";

import { ArrowLeft, ArrowRight, Check, Flag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { removeQuizQuestion } from "@/app/actions/quizzes";
import { useStudyContext } from "@/components/assistant/use-study-context";
import {
  isAnsweredCorrectly,
  optionDisplayOrder,
  type QuizAnswers,
  type QuizChecked,
} from "@/components/quizzes/quiz-attempt";
import { QuizQuestionView } from "@/components/quizzes/quiz-question-view";
import { QuizResults } from "@/components/quizzes/quiz-results";
import {
  buildQuizCheckedQuestionContext,
  buildQuizQuestionContext,
  buildQuizResultsContext,
} from "@/components/quizzes/quiz-study-context";
import { useQuizShortcuts } from "@/components/quizzes/use-quiz-shortcuts";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { useLeaveGuard } from "@/lib/navigation/use-leave-guard";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface QuizPlayerProps {
  quiz: { id: string; title: string; questions: QuizQuestion[] };
  folderPath: string;
  /** Seeds the first attempt's option order; the server picks it per visit. */
  initialSeed: string;
}

/**
 * Takes a quiz one question at a time, checking each answer inline with its
 * explanation, then shows a summary at the end. Attempts are stateless:
 * answers live only here, so leaving mid-quiz asks to confirm.
 *
 * @example <QuizPlayer quiz={quiz} folderPath="Calculus::Exam 1" initialSeed={seed} />
 */
export function QuizPlayer({
  quiz,
  folderPath,
  initialSeed,
}: Readonly<QuizPlayerProps>) {
  const [questions, setQuestions] = useState(quiz.questions);
  const [seed, setSeed] = useState(initialSeed);
  const [phase, setPhase] = useState<"question" | "results">("question");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [checked, setChecked] = useState<QuizChecked>({});
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  useLeaveGuard(
    phase === "question" && Object.keys(answers).length > 0,
    (proceed) => setPendingLeave(() => proceed),
  );

  const question = questions[index];
  const isCurrentChecked = Boolean(question && checked[question.id]);
  const hasCurrentAnswer =
    question !== undefined && answers[question.id] !== undefined;

  const source = { title: quiz.title, folderPath, questions, seed };
  useStudyContext(
    phase === "results"
      ? buildQuizResultsContext(source, answers)
      : isCurrentChecked && question
        ? buildQuizCheckedQuestionContext(source, index, answers[question.id])
        : buildQuizQuestionContext(source, index),
  );

  const isLast = index === questions.length - 1;
  const unansweredIndices = questions.flatMap((candidate, candidateIndex) =>
    answers[candidate.id] === undefined ? [candidateIndex] : [],
  );
  const firstUnansweredIndex = unansweredIndices[0];
  const unanswered = unansweredIndices.length;

  function choose(storedIndex: number) {
    if (!question || checked[question.id]) return;
    setAnswers({ ...answers, [question.id]: storedIndex });
  }

  function checkCurrent() {
    if (!question || answers[question.id] === undefined) return;
    setChecked({ ...checked, [question.id]: true });
  }

  function next() {
    if (isLast) requestFinish();
    else setIndex(index + 1);
  }

  function confirmOrNext() {
    if (!isCurrentChecked) {
      if (hasCurrentAnswer) checkCurrent();
      return;
    }
    next();
  }

  function requestFinish() {
    if (unanswered > 0) setConfirmingFinish(true);
    else finish();
  }

  function finish() {
    setConfirmingFinish(false);
    setPhase("results");
    window.scrollTo?.({ top: 0 });
  }

  function retake() {
    setSeed(crypto.randomUUID());
    setAnswers({});
    setChecked({});
    setIndex(0);
    setPhase("question");
    window.scrollTo?.({ top: 0 });
  }

  async function removeQuestion(questionId: string): Promise<boolean> {
    const result = await removeQuizQuestion({ id: quiz.id, questionId });
    if (!result.success) {
      toast.error(resolveActionErrorMessage(result));
      return false;
    }
    setQuestions(questions.filter((candidate) => candidate.id !== questionId));
    toast.success("Question removed.");
    return true;
  }

  useQuizShortcuts(
    phase === "question" && !confirmingFinish && pendingLeave === null,
    question?.options.length ?? 0,
    {
      onChoose: (displayIndex) => {
        if (!question) return;
        const stored = optionDisplayOrder(
          question.id,
          question.options.length,
          seed,
        )[displayIndex];
        if (stored !== undefined) choose(stored);
      },
      onConfirm: confirmOrNext,
      onNext: next,
      onPrevious: () => setIndex(Math.max(0, index - 1)),
    },
  );

  if (phase === "results") {
    return (
      <QuizResults
        questions={questions}
        answers={answers}
        seed={seed}
        onRetake={retake}
        onRemoveQuestion={removeQuestion}
      />
    );
  }

  if (!question) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ProgressBar
          value={(index + 1) / questions.length}
          className="flex-1"
        />
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
          <span aria-hidden>
            {index + 1}/{questions.length}
          </span>
          <span className="sr-only">
            Question {index + 1} of {questions.length}
          </span>
        </p>
      </div>
      <QuizQuestionView
        key={`${seed}:${question.id}`}
        question={question}
        seed={seed}
        selected={answers[question.id]}
        checked={isCurrentChecked}
        onSelect={choose}
      />
      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <Button
          type="button"
          variant="outline"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          <ArrowLeft className="size-4" />
          Previous
        </Button>
        {isCurrentChecked ? (
          isLast ? (
            <Button type="button" onClick={requestFinish}>
              <Flag className="size-4" />
              Finish
            </Button>
          ) : (
            <Button type="button" onClick={next}>
              Next
              <ArrowRight className="size-4" />
            </Button>
          )
        ) : (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground hover:text-foreground"
              onClick={next}
            >
              {isLast ? "Finish" : "Skip"}
            </Button>
            <Button
              type="button"
              disabled={!hasCurrentAnswer}
              onClick={checkCurrent}
            >
              <Check className="size-4" />
              Check
            </Button>
          </div>
        )}
      </div>
      <QuizQuestionNav
        questions={questions}
        currentIndex={index}
        answers={answers}
        checked={checked}
        onSelect={setIndex}
      />
      <ActionConfirmationDialog
        open={confirmingFinish}
        onOpenChange={(open) => {
          setConfirmingFinish(open);
          if (
            !open &&
            question &&
            answers[question.id] !== undefined &&
            firstUnansweredIndex !== undefined
          ) {
            setIndex(firstUnansweredIndex);
          }
        }}
        title="Finish quiz"
        description={`${unanswered} ${unanswered === 1 ? "question is" : "questions are"} unanswered and will count as wrong.`}
        confirmLabel="Finish"
        pendingLabel="Finishing…"
        confirmVariant="default"
        isPending={false}
        onConfirm={finish}
        cancelLabel="Keep answering"
      />
      <ActionConfirmationDialog
        open={pendingLeave !== null}
        onOpenChange={(open) => {
          if (!open) setPendingLeave(null);
        }}
        title="Leave quiz"
        description="Answers aren't saved, so leaving ends this attempt."
        confirmLabel="Leave"
        pendingLabel="Leaving…"
        confirmVariant="destructive"
        isPending={false}
        onConfirm={() => {
          const proceed = pendingLeave;
          setPendingLeave(null);
          proceed?.();
        }}
        cancelLabel="Keep answering"
      />
    </div>
  );
}

interface QuizQuestionNavProps {
  questions: readonly QuizQuestion[];
  currentIndex: number;
  answers: QuizAnswers;
  checked: QuizChecked;
  onSelect: (index: number) => void;
}

/**
 * Compact numbered strip for jumping directly to any question (and spotting
 * unanswered or checked ones) during an attempt.
 */
function QuizQuestionNav({
  questions,
  currentIndex,
  answers,
  checked,
  onSelect,
}: Readonly<QuizQuestionNavProps>) {
  if (questions.length <= 1) return null;

  const success = getStatusToneClasses("success");
  const danger = getStatusToneClasses("danger");

  return (
    <nav aria-label="Questions" className="flex flex-wrap gap-1">
      {questions.map((question, candidateIndex) => {
        const isCurrent = candidateIndex === currentIndex;
        const isAnswered = answers[question.id] !== undefined;
        const isChecked = Boolean(checked[question.id]);
        const isCorrect = isChecked && isAnsweredCorrectly(question, answers);
        const statusLabel = isChecked
          ? isCorrect
            ? "correct"
            : "wrong"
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
              "flex size-6 items-center justify-center rounded-md border text-[11px] tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              isChecked
                ? [
                    isCorrect
                      ? [
                          success.border,
                          success.bg,
                          success.text,
                          success.hover,
                        ]
                      : [danger.border, danger.bg, danger.text, danger.hover],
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
