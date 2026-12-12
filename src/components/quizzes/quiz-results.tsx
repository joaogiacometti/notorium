"use client";

import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import {
  isAnsweredCorrectly,
  optionDisplayOrder,
  type QuizAnswers,
  scoreQuizAttempt,
} from "@/components/quizzes/quiz-attempt";
import { QuizInlineText } from "@/components/quizzes/quiz-inline-text";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

type ResultsFilter = "all" | "missed";

interface QuizResultsProps {
  questions: readonly QuizQuestion[];
  answers: QuizAnswers;
  seed: string;
  onRetake: () => void;
  /** Resolves true once the question is removed from the saved quiz. */
  onRemoveQuestion: (questionId: string) => Promise<boolean>;
}

/**
 * The end of an attempt: the score, then every question with the user's
 * answer, the correct one, and why. Nothing here is saved.
 *
 * @example <QuizResults questions={questions} answers={answers} seed={seed} onRetake={retake} onRemoveQuestion={remove} />
 */
export function QuizResults({
  questions,
  answers,
  seed,
  onRetake,
  onRemoveQuestion,
}: Readonly<QuizResultsProps>) {
  const [filter, setFilter] = useState<ResultsFilter>("all");
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const removeNumber =
    questions.findIndex((question) => question.id === removeTargetId) + 1;
  const [removing, setRemoving] = useState(false);
  const { correct, total } = scoreQuizAttempt(questions, answers);
  const missedCount = total - correct;
  const showFilter = missedCount > 0 && correct > 0;
  const effectiveFilter: ResultsFilter = showFilter ? filter : "all";
  const visibleQuestions = questions
    .map((question, index) => ({ question, number: index + 1 }))
    .filter(({ question }) =>
      effectiveFilter === "missed"
        ? !isAnsweredCorrectly(question, answers)
        : true,
    );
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
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="quiz-results-heading"
            className="text-xl font-semibold tracking-tight"
          >
            {correct} of {total} correct
          </h2>
          <div className="flex items-center gap-2">
            {showFilter ? (
              <fieldset>
                <legend className="sr-only">Filter questions</legend>
                <div className="inline-grid h-9 grid-flow-col auto-cols-fr items-center rounded-lg border border-border bg-muted/50 p-0.5 dark:bg-background/70">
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
            <Button type="button" variant="outline" onClick={onRetake}>
              <RotateCcw className="size-4" />
              Retake
            </Button>
          </div>
        </div>
        <ProgressBar
          value={correct / Math.max(total, 1)}
          fillClassName={success.fill}
        />
      </div>
      <TooltipProvider>
        <ol className="divide-y">
          {visibleQuestions.map(({ question, number }) => (
            <li key={question.id} className="py-6 first:pt-2">
              <QuestionResult
                question={question}
                number={number}
                chosen={answers[question.id]}
                seed={seed}
                canRemove={questions.length > 1}
                onRemove={() => setRemoveTargetId(question.id)}
              />
            </li>
          ))}
        </ol>
      </TooltipProvider>
      <ActionConfirmationDialog
        open={removeTargetId !== null}
        onOpenChange={(open) => {
          if (!open && !removing) setRemoveTargetId(null);
        }}
        title={`Remove question ${removeNumber}`}
        description="It is removed from this quiz for every future attempt. This can't be undone."
        confirmLabel="Remove"
        pendingLabel="Removing…"
        confirmVariant="destructive"
        isPending={removing}
        onConfirm={() => void confirmRemove()}
      />
    </section>
  );
}

interface QuestionResultProps {
  question: QuizQuestion;
  number: number;
  chosen: number | undefined;
  seed: string;
  canRemove: boolean;
  onRemove: () => void;
}

function QuestionResult({
  question,
  number,
  chosen,
  seed,
  canRemove,
  onRemove,
}: Readonly<QuestionResultProps>) {
  const correct = chosen === question.correctIndex;
  const order = optionDisplayOrder(question.id, question.options.length, seed);
  const success = getStatusToneClasses("success");
  const danger = getStatusToneClasses("danger");
  const status = correct
    ? "Correct"
    : chosen === undefined
      ? "Unanswered"
      : "Wrong";
  const StatusIcon = correct ? Check : X;
  return (
    <article className="group flex gap-3">
      <StatusIcon
        role="img"
        aria-label={status}
        className={cn(
          "mt-1 size-4 shrink-0",
          correct ? success.text : danger.text,
        )}
      />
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
                  <Trash2 className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Remove question</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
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
        {chosen === undefined ? (
          <p className="text-xs text-muted-foreground">Not answered</p>
        ) : null}
        <div className="text-sm leading-relaxed text-foreground/90">
          <AssistantRichReply text={question.explanation} />
        </div>
      </div>
    </article>
  );
}
