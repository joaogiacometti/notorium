"use client";

import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import {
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
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const removeNumber =
    questions.findIndex((question) => question.id === removeTargetId) + 1;
  const [removing, setRemoving] = useState(false);
  const { correct, total } = scoreQuizAttempt(questions, answers);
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
        <div className="flex items-center justify-between gap-4">
          <h2
            id="quiz-results-heading"
            className="text-xl font-semibold tracking-tight"
          >
            {correct} of {total} correct
          </h2>
          <Button type="button" variant="outline" onClick={onRetake}>
            <RotateCcw className="size-4" />
            Retake
          </Button>
        </div>
        <ProgressBar
          value={correct / Math.max(total, 1)}
          fillClassName={success.fill}
        />
      </div>
      <TooltipProvider>
        <ol className="divide-y">
          {questions.map((question, index) => (
            <li key={question.id} className="py-6 first:pt-2">
              <QuestionResult
                question={question}
                number={index + 1}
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
        <ul className="space-y-1">
          {order.map((stored, display) => {
            const isKey = stored === question.correctIndex;
            const isChosen = stored === chosen;
            return (
              <li
                key={stored}
                className={cn(
                  "flex items-start gap-3 rounded-md px-2 py-1.5 text-sm",
                  isKey && [success.bg, success.text],
                  isChosen && !isKey && [danger.bg, danger.text],
                  !isKey && !isChosen && "text-muted-foreground",
                )}
              >
                <span className="w-4 shrink-0 text-center tabular-nums">
                  {display + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <QuizInlineText text={question.options[stored] ?? ""} />
                </span>
                {isChosen ? (
                  <span className="shrink-0 text-xs">Your answer</span>
                ) : null}
                {isKey ? <span className="sr-only">Correct answer</span> : null}
              </li>
            );
          })}
        </ul>
        {chosen === undefined ? (
          <p className="text-xs text-muted-foreground">Not answered</p>
        ) : null}
        <div className="text-sm text-muted-foreground">
          <AssistantRichReply text={question.explanation} />
        </div>
      </div>
    </article>
  );
}
