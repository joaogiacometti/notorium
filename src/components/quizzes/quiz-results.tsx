"use client";

import {
  ArrowCounterClockwiseIcon,
  TargetIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import {
  chosenOption,
  isAnsweredCorrectly,
  optionDisplayOrder,
  type QuizAnswerGrade,
  type QuizAnswers,
  type QuizGrades,
  questionOutcome,
  scoreQuizAttempt,
  wrongOptionFeedback,
} from "@/components/quizzes/quiz-attempt";
import {
  QuizInlineText,
  QuizOptionMistake,
} from "@/components/quizzes/quiz-inline-text";
import { outcomeStyle } from "@/components/quizzes/quiz-outcome";
import { WrittenAnswerKey } from "@/components/quizzes/quiz-written-question";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { Noto } from "@/components/shared/noto";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type {
  MultipleChoiceQuestion,
  QuizQuestion,
  ShortAnswerQuestion,
} from "@/features/quizzes/contract";
import { splitDollarMath } from "@/lib/math/dollar-math";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

type ResultsFilter = "all" | "missed";

interface QuizResultsProps {
  questions: readonly QuizQuestion[];
  answers: QuizAnswers;
  grades: QuizGrades;
  seed: string;
  /** Whether these are a practice round's missed questions, not the whole quiz. */
  practice: boolean;
  onRetake: () => void;
  /** Starts a round of only these questions, the ones not answered correctly. */
  onPracticeMissed: (questionIds: string[]) => void;
  /** Resolves true once the question is removed from the saved quiz. */
  onRemoveQuestion: (questionId: string) => Promise<boolean>;
}

/**
 * The end of an attempt: the score, then every question with the user's
 * answer, the correct one, and why. Missed questions can be practiced again
 * on their own. Nothing here is saved.
 *
 * @example <QuizResults questions={questions} answers={answers} grades={grades} seed={seed} practice={false} onRetake={retake} onPracticeMissed={practice} onRemoveQuestion={remove} />
 */
export function QuizResults({
  questions,
  answers,
  grades,
  seed,
  practice,
  onRetake,
  onPracticeMissed,
  onRemoveQuestion,
}: Readonly<QuizResultsProps>) {
  const [filter, setFilter] = useState<ResultsFilter>("all");
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const removeNumber =
    questions.findIndex((question) => question.id === removeTargetId) + 1;
  const [removing, setRemoving] = useState(false);
  const { points, total } = scoreQuizAttempt(questions, answers, grades);
  const numbered = questions.map((question, index) => ({
    question,
    number: index + 1,
  }));
  const missed = numbered.filter(
    ({ question }) => !isAnsweredCorrectly(question, answers, grades),
  );
  const missedCount = missed.length;
  const corrected = practice ? total - missedCount : 0;
  const showFilter = missedCount > 0 && missedCount < total;
  const visibleQuestions =
    showFilter && filter === "missed" ? missed : numbered;
  const effectiveFilter: ResultsFilter = showFilter ? filter : "all";
  const success = getStatusToneClasses("success");
  async function confirmRemove() {
    if (!removeTargetId) return;
    setRemoving(true);
    const removed = await onRemoveQuestion(removeTargetId);
    setRemoving(false);
    if (removed) setRemoveTargetId(null);
  }

  return (
    <section aria-labelledby="quiz-results-heading" className="space-y-6">
      {/* The score and one next step; the filter belongs to the list below. */}
      <div className="space-y-4 rounded-2xl bg-scene p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="quiz-results-heading"
              className="text-2xl font-extrabold tracking-tight sm:text-3xl"
            >
              {formatPoints(points)} of {total} correct
            </h2>
            {Number.isInteger(points) ? null : (
              <p className="text-xs text-muted-foreground">
                Partly correct answers count as half.
              </p>
            )}
            {practice ? (
              <p className="text-xs text-muted-foreground">
                Practice round of missed questions
              </p>
            ) : null}
            <p className="mt-1 text-sm text-muted-foreground">
              {resultMessage(corrected, missedCount)}
            </p>
          </div>
          <Noto
            celebrate={!missedCount || corrected > 0}
            className="w-1/4 max-w-32 shrink-0"
          />
        </div>
        <ProgressBar
          className="bg-card"
          value={points / Math.max(total, 1)}
          fillClassName={success.fill}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={missedCount > 0 ? "ghost" : "outline"}
            className={cn(
              missedCount > 0 && "text-muted-foreground hover:text-foreground",
            )}
            onClick={onRetake}
          >
            <ArrowCounterClockwiseIcon aria-hidden />
            {practice ? "Retake all" : "Retake"}
          </Button>
          {missedCount > 0 ? (
            <Button
              type="button"
              onClick={() =>
                onPracticeMissed(missed.map(({ question }) => question.id))
              }
            >
              <TargetIcon aria-hidden />
              Practice missed
            </Button>
          ) : null}
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <h3 className="text-sm font-medium">Your answers</h3>
          {showFilter ? (
            <fieldset>
              <legend className="sr-only">Filter questions</legend>
              <div className="inline-grid h-8 grid-flow-col auto-cols-fr items-center rounded-lg border border-border bg-muted/50 p-0.5 dark:bg-background/70">
                {(
                  [
                    { id: "all", label: `All (${total})` },
                    { id: "missed", label: `Missed (${missedCount})` },
                  ] as const
                ).map((option) => {
                  const selected = option.id === effectiveFilter;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFilter(option.id)}
                      className={cn(
                        "inline-flex h-full items-center justify-center rounded-md border px-2.5 text-xs whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "border-border bg-card font-medium text-foreground dark:bg-accent"
                          : "border-transparent text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </div>
        <TooltipProvider>
          <ol className="divide-y">
            {visibleQuestions.map(({ question, number }) => (
              <li key={question.id} className="py-6 first:pt-2">
                <AnswerResult
                  question={question}
                  number={number}
                  answers={answers}
                  grades={grades}
                  seed={seed}
                  canRemove={questions.length > 1}
                  onRemove={() => setRemoveTargetId(question.id)}
                />
              </li>
            ))}
          </ol>
        </TooltipProvider>
      </div>
      <ActionConfirmationDialog
        open={removeTargetId !== null}
        onOpenChange={(open) => {
          if (!open && !removing) setRemoveTargetId(null);
        }}
        title={`Remove question ${removeNumber}`}
        description="It is removed from this quiz for every future attempt. This can't be undone."
        confirmLabel="Remove"
        confirmVariant="destructive"
        isPending={removing}
        onConfirm={() => void confirmRemove()}
      />
    </section>
  );
}

interface AnswerResultProps {
  question: QuizQuestion;
  number: number;
  answers: QuizAnswers;
  grades: QuizGrades;
  seed: string;
  canRemove: boolean;
  onRemove: () => void;
}

// The status icon, the stem with its remove control, then the answer.
function AnswerResult({
  question,
  number,
  answers,
  grades,
  seed,
  canRemove,
  onRemove,
}: Readonly<AnswerResultProps>) {
  const { status, classes, Icon } = outcomeStyle(
    questionOutcome(question, answers, grades),
  );
  return (
    <article className="group flex gap-3">
      <span role="img" aria-label={status} className="mt-1 shrink-0">
        <Icon
          aria-hidden
          weight="bold"
          className={cn("size-4", classes.text)}
        />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex items-start gap-2">
          <h3 className="sr-only">Question {number}</h3>
          <div className="min-w-0 flex-1">
            <AssistantRichReply text={question.prompt} />
          </div>
          {canRemove ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="-mt-1 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  aria-label={`Remove question ${number}`}
                  onClick={onRemove}
                >
                  <TrashIcon aria-hidden />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Remove question</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        {question.type === "short_answer" ? (
          <WrittenResult question={question} grade={grades[question.id]} />
        ) : (
          <ChoiceResult
            question={question}
            chosen={chosenOption(question, answers)}
            seed={seed}
          />
        )}
      </div>
    </article>
  );
}

function ChoiceResult({
  question,
  chosen,
  seed,
}: Readonly<{
  question: MultipleChoiceQuestion;
  chosen: number | undefined;
  seed: string;
}>) {
  const order = optionDisplayOrder(question.id, question.options.length, seed);
  const success = getStatusToneClasses("success");
  const danger = getStatusToneClasses("danger");
  const mistake = wrongOptionFeedback(question, chosen);
  return (
    <>
      {chosen === undefined ? (
        <p className="text-xs text-muted-foreground">Not answered</p>
      ) : null}
      <ul className="space-y-1.5">
        {order.map((stored, display) => {
          const isKey = stored === question.correctIndex;
          const isChosen = stored === chosen;
          return (
            <li
              key={stored}
              className={cn(
                "flex items-start gap-3 rounded-md border px-3 py-2 text-sm",
                isKey && [success.border, success.bg, "text-foreground"],
                isChosen &&
                  !isKey && [danger.border, danger.bg, "text-foreground"],
                !isKey &&
                  !isChosen &&
                  "border-transparent text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "w-4 shrink-0 text-center tabular-nums",
                  isKey && [success.text, "font-semibold"],
                  isChosen && !isKey && [danger.text, "font-semibold"],
                )}
              >
                {display + 1}
              </span>
              <span className="min-w-0 flex-1">
                <QuizInlineText text={question.options[stored] ?? ""} />
                {isChosen && mistake ? (
                  <QuizOptionMistake text={mistake} />
                ) : null}
              </span>
              {isChosen ? (
                <span
                  className={cn(
                    "shrink-0 text-xs font-medium",
                    isKey ? success.text : danger.text,
                  )}
                >
                  Your answer
                  <span className="sr-only">
                    {isKey ? ", correct" : ", wrong"}
                  </span>
                </span>
              ) : isKey ? (
                <span
                  className={cn("shrink-0 text-xs font-medium", success.text)}
                >
                  Correct answer
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="text-sm leading-relaxed text-foreground/90">
        <AssistantRichReply text={question.explanation} />
      </div>
    </>
  );
}

function WrittenResult({
  question,
  grade,
}: Readonly<{
  question: ShortAnswerQuestion;
  grade: QuizAnswerGrade | undefined;
}>) {
  if (!grade) {
    return (
      <>
        <p className="text-xs text-muted-foreground">Not checked</p>
        <WrittenAnswerKey question={question} />
      </>
    );
  }
  const { label, classes } = outcomeStyle(grade.verdict);
  const retried = grade.tries > 1;
  const answerHasMath = splitDollarMath(grade.answer).some(
    (part) => part.kind === "math",
  );
  return (
    <>
      <div
        className={cn(
          "space-y-1 rounded-md border px-3 py-2 text-sm",
          classes.border,
          classes.bg,
        )}
      >
        <p className={cn("text-xs font-medium", classes.text)}>
          Your answer · {label}
          {retried ? ` after ${grade.tries} tries` : null}
        </p>
        {answerHasMath ? (
          <div className="text-foreground">
            <AssistantRichReply text={grade.answer} />
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-foreground">{grade.answer}</p>
        )}
        <div className="text-muted-foreground">
          <AssistantRichReply text={grade.feedback} />
        </div>
        {retried ? (
          <p className="text-xs text-muted-foreground">
            Scored on your first try:{" "}
            {outcomeStyle(grade.firstVerdict).label.toLowerCase()}
          </p>
        ) : null}
      </div>
      <WrittenAnswerKey question={question} />
    </>
  );
}

// Half credit reads as a fraction, not a decimal: "7½ of 10".
function formatPoints(points: number) {
  const whole = Math.floor(points);
  if (points === whole) return String(whole);
  return `${whole || ""}½`;
}

function resultMessage(corrected: number, missed: number) {
  if (corrected > 0) {
    const right =
      corrected === 1 ? "one tricky question" : `${corrected} tricky questions`;
    return missed
      ? `You got ${right} right this time. Try the remaining ones when you’re ready.`
      : `You got ${right} right this time.`;
  }
  return missed
    ? "Read the explanations below, then try the tricky ones again."
    : "Every answer was right.";
}
