"use client";

import { ArrowLeft, ArrowRight, Check, Flag } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { removeQuizQuestion } from "@/app/actions/quizzes";
import { useStudyContext } from "@/components/assistant/use-study-context";
import {
  chosenOption,
  hasInput,
  isQuestionClosed,
  optionDisplayOrder,
  type QuizAnswers,
  type QuizChecked,
  type QuizGrades,
  questionOutcome,
} from "@/components/quizzes/quiz-attempt";
import { outcomeStyle } from "@/components/quizzes/quiz-outcome";
import { QuizQuestionView } from "@/components/quizzes/quiz-question-view";
import { QuizResults } from "@/components/quizzes/quiz-results";
import {
  buildQuizCheckedQuestionContext,
  buildQuizQuestionContext,
  buildQuizResultsContext,
} from "@/components/quizzes/quiz-study-context";
import { QuizWrittenQuestionView } from "@/components/quizzes/quiz-written-question";
import { useQuizGrading } from "@/components/quizzes/use-quiz-grading";
import { useQuizShortcuts } from "@/components/quizzes/use-quiz-shortcuts";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { useLeaveGuard } from "@/lib/navigation/use-leave-guard";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { runViewMotion } from "@/lib/ui/view-motion";
import { cn } from "@/lib/utils";

interface QuizPlayerProps {
  quiz: { id: string; title: string; questions: QuizQuestion[] };
  folderPath: string;
  /** Seeds the first attempt's option order; the server picks it per visit. */
  initialSeed: string;
}

/**
 * Takes a quiz one question at a time, checking each answer inline with its
 * explanation, then shows a summary at the end. Written answers are graded by
 * the model; a try that misses gets a hint, and tries go on until one is
 * correct or the user shows the answer; the first try scores. The results can
 * start a practice round of just the missed questions, so they are retrieved
 * again after a delay. Attempts are stateless: answers and grades live only
 * here, so leaving mid-quiz asks to confirm.
 *
 * @example <QuizPlayer quiz={quiz} folderPath="Calculus::Exam 1" initialSeed={seed} />
 */
export function QuizPlayer({
  quiz,
  folderPath,
  initialSeed,
}: Readonly<QuizPlayerProps>) {
  const [allQuestions, setAllQuestions] = useState(quiz.questions);
  // The ids a practice round is limited to; null plays the whole quiz.
  const [practiceIds, setPracticeIds] = useState<readonly string[] | null>(
    null,
  );
  const questions = practiceIds
    ? allQuestions.filter((candidate) => practiceIds.includes(candidate.id))
    : allQuestions;
  const [seed, setSeed] = useState(initialSeed);
  const [phase, setPhase] = useState<"question" | "results">("question");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [checked, setChecked] = useState<QuizChecked>({});
  const grading = useQuizGrading(quiz.id);
  const { grades } = grading;
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  useLeaveGuard(
    phase === "question" && Object.values(answers).some(hasInput),
    (proceed) => setPendingLeave(() => proceed),
  );

  const question = questions[index];
  const isCurrentChecked =
    question !== undefined && isQuestionClosed(question, checked, grades);
  const currentAnswer = question ? answers[question.id] : undefined;
  const currentText =
    typeof currentAnswer === "string" ? currentAnswer.trim() : "";
  const currentGrade = question ? grades[question.id] : undefined;
  const isGradingCurrent =
    question !== undefined && Boolean(grading.grading[question.id]);
  useFeedbackInView(
    actionsRef,
    // A new round restarts the same questions with their checks cleared.
    `${seed}:${question?.id}`,
    `${isCurrentChecked}:${currentGrade?.tries ?? 0}`,
  );
  // A retry needs a changed answer: grading the same text again would only
  // spend the budget.
  const canCheck =
    question?.type === "short_answer"
      ? currentText !== "" &&
        currentText !== currentGrade?.answer &&
        !isGradingCurrent
      : currentAnswer !== undefined;

  const source = { title: quiz.title, folderPath, questions, seed };
  useStudyContext(
    phase === "results"
      ? buildQuizResultsContext(source, answers, grades)
      : isCurrentChecked
        ? buildQuizCheckedQuestionContext(source, index, answers, grades)
        : buildQuizQuestionContext(source, index, grades),
  );

  const isLast = index === questions.length - 1;
  const unansweredIndices = questions.flatMap((candidate, candidateIndex) =>
    questionOutcome(candidate, answers, grades) === "unanswered"
      ? [candidateIndex]
      : [],
  );
  const firstUnansweredIndex = unansweredIndices[0];
  const unanswered = unansweredIndices.length;
  // Written answers count only once graded; typed but unchecked ones are named.
  const hasUncheckedWriting = questions.some(
    (candidate) =>
      candidate.type === "short_answer" &&
      hasInput(answers[candidate.id]) &&
      grades[candidate.id] === undefined,
  );

  function choose(storedIndex: number) {
    if (!question || isCurrentChecked) return;
    setAnswers({ ...answers, [question.id]: storedIndex });
  }

  function write(text: string) {
    if (!question || isCurrentChecked) return;
    setAnswers({ ...answers, [question.id]: text });
  }

  function checkCurrent() {
    if (!question || !canCheck) return;
    if (question.type === "short_answer") {
      void grading.grade(question.id, currentText);
      return;
    }
    setChecked({ ...checked, [question.id]: true });
  }

  // The box returns to the graded text, which the results show.
  function revealWritten() {
    if (!question || !currentGrade) return;
    setAnswers({ ...answers, [question.id]: currentGrade.answer });
    setChecked({ ...checked, [question.id]: true });
  }

  // Questions slide like pages: forward to the left, back to the right.
  function goTo(target: number) {
    if (target === index) return;
    runViewMotion("quiz-step", target > index ? "forward" : "back", () =>
      setIndex(target),
    );
  }

  function next() {
    if (isLast) requestFinish();
    else goTo(index + 1);
  }

  function confirmOrNext() {
    if (isCurrentChecked) next();
    else checkCurrent();
  }

  function requestFinish() {
    if (unanswered > 0) setConfirmingFinish(true);
    else finish();
  }

  // A grade still in flight would change the results after they show.
  function finish() {
    grading.cancel();
    setConfirmingFinish(false);
    setPhase("results");
    window.scrollTo?.({ top: 0 });
  }

  function startRound(ids: readonly string[] | null) {
    grading.reset();
    setSeed(crypto.randomUUID());
    setAnswers({});
    setChecked({});
    setPracticeIds(ids);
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
    setAllQuestions(
      allQuestions.filter((candidate) => candidate.id !== questionId),
    );
    toast.success("Question removed.");
    return true;
  }

  useQuizShortcuts(
    phase === "question" && !confirmingFinish && pendingLeave === null,
    question?.type === "multiple_choice" ? question.options.length : 0,
    {
      onChoose: (displayIndex) => {
        if (question?.type !== "multiple_choice") return;
        const stored = optionDisplayOrder(
          question.id,
          question.options.length,
          seed,
        )[displayIndex];
        if (stored !== undefined) choose(stored);
      },
      onConfirm: confirmOrNext,
      onNext: next,
      onPrevious: () => goTo(Math.max(0, index - 1)),
    },
  );

  if (phase === "results") {
    return (
      <QuizResults
        questions={questions}
        answers={answers}
        grades={grades}
        seed={seed}
        practice={practiceIds !== null}
        onRetake={() => startRound(null)}
        onPracticeMissed={startRound}
        onRemoveQuestion={removeQuestion}
      />
    );
  }

  if (!question) return null;

  const completed = questions.filter((candidate) =>
    isQuestionClosed(candidate, checked, grades),
  ).length;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-sm tabular-nums">
          <p className="font-bold text-primary">
            {practiceIds ? "Practice round, question" : "Question"} {index + 1}{" "}
            of {questions.length}
          </p>
          <p role="status" className="text-muted-foreground">
            {completed} complete
          </p>
        </div>
        <ProgressBar value={completed / questions.length} />
      </div>
      {question.type === "multiple_choice" ? (
        <QuizQuestionView
          key={`${seed}:${question.id}`}
          question={question}
          seed={seed}
          selected={chosenOption(question, answers)}
          checked={isCurrentChecked}
          onSelect={choose}
        />
      ) : (
        <QuizWrittenQuestionView
          key={`${seed}:${question.id}`}
          question={question}
          answer={typeof currentAnswer === "string" ? currentAnswer : ""}
          grade={currentGrade}
          closed={isCurrentChecked}
          grading={isGradingCurrent}
          onChange={write}
        />
      )}
      <div
        ref={actionsRef}
        className="flex scroll-mb-4 flex-wrap items-center justify-between gap-2 border-t pt-3"
      >
        <Button
          type="button"
          variant="outline"
          disabled={index === 0}
          onClick={() => goTo(index - 1)}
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
            {currentGrade ? (
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                disabled={isGradingCurrent}
                onClick={revealWritten}
              >
                Show answer
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                disabled={isGradingCurrent}
                onClick={next}
              >
                {isLast ? "Finish" : "Skip"}
              </Button>
            )}
            <Button
              type="button"
              disabled={!canCheck}
              aria-busy={isGradingCurrent || undefined}
              onClick={checkCurrent}
            >
              <AsyncButtonContent
                pending={isGradingCurrent}
                idleLabel={currentGrade ? "Check again" : "Check"}
                idleIcon={<Check className="size-4" />}
              />
            </Button>
          </div>
        )}
      </div>
      <QuizQuestionNav
        questions={questions}
        currentIndex={index}
        answers={answers}
        grades={grades}
        checked={checked}
        onSelect={goTo}
      />
      <ActionConfirmationDialog
        open={confirmingFinish}
        onOpenChange={(open) => {
          setConfirmingFinish(open);
          if (
            !open &&
            question &&
            questionOutcome(question, answers, grades) !== "unanswered" &&
            firstUnansweredIndex !== undefined
          ) {
            setIndex(firstUnansweredIndex);
          }
        }}
        title="Finish quiz"
        description={`${unanswered} ${unanswered === 1 ? "question is" : "questions are"} ${hasUncheckedWriting ? "unanswered or unchecked" : "unanswered"} and will count as wrong.`}
        confirmLabel="Finish"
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

/**
 * Scrolls the answer's controls into view when a check changes what shows on
 * the same question (feedback, a hint, the model answer): on a phone they land
 * below the fold. Moving to another question leaves the scroll alone.
 */
function useFeedbackInView(
  ref: RefObject<HTMLElement | null>,
  questionId: string,
  feedback: string,
) {
  const shown = useRef({ questionId, feedback });
  useEffect(() => {
    const last = shown.current;
    shown.current = { questionId, feedback };
    if (last.questionId === questionId && last.feedback !== feedback) {
      ref.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [ref, questionId, feedback]);
}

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
 */
function QuizQuestionNav({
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
