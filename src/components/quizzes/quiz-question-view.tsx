"use client";

import { Check, X } from "lucide-react";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import { optionDisplayOrder } from "@/components/quizzes/quiz-attempt";
import { QuizInlineText } from "@/components/quizzes/quiz-inline-text";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface QuizQuestionViewProps {
  question: QuizQuestion;
  seed: string;
  /** Stored index of the chosen option, if any. */
  selected: number | undefined;
  /** True once the user has checked this question's answer. */
  checked: boolean;
  onSelect: (storedIndex: number) => void;
}

/**
 * One question of an attempt: its stem and the options in this attempt's
 * order, numbered by the key that picks them. Unchecked questions show no
 * feedback; once checked, options lock and the answer key and explanation
 * appear inline.
 *
 * @example <QuizQuestionView question={q} seed={seed} selected={undefined} checked={false} onSelect={choose} />
 */
export function QuizQuestionView({
  question,
  seed,
  selected,
  checked,
  onSelect,
}: Readonly<QuizQuestionViewProps>) {
  const order = optionDisplayOrder(question.id, question.options.length, seed);
  const success = getStatusToneClasses("success");
  const danger = getStatusToneClasses("danger");
  const isCorrect = checked && selected === question.correctIndex;

  return (
    <section
      aria-labelledby={`quiz-question-${question.id}`}
      className="space-y-4"
    >
      <div
        id={`quiz-question-${question.id}`}
        className="text-base leading-snug font-medium sm:text-[17px]"
      >
        <AssistantRichReply text={question.prompt} />
      </div>
      <fieldset className="space-y-2">
        <legend className="sr-only">Answer options</legend>
        {order.map((stored, display) => {
          const isSelected = selected === stored;
          const isKey = stored === question.correctIndex;
          const showKey = checked && isKey;
          const showWrong = checked && isSelected && !isKey;
          const showQuiet = checked && !isKey && !isSelected;

          return (
            <button
              key={stored}
              type="button"
              data-quiz-option
              aria-pressed={isSelected}
              disabled={checked}
              onClick={() => onSelect(stored)}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default sm:text-[15px]",
                !checked && "hover:bg-muted/50",
                !checked &&
                  isSelected &&
                  "border-primary bg-muted hover:bg-muted",
                showKey && [success.border, success.bg, "text-foreground"],
                showWrong && [danger.border, danger.bg, "text-foreground"],
                showQuiet && "border-border/50 text-muted-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold tabular-nums",
                  !checked &&
                    (isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "text-muted-foreground"),
                  showKey && [
                    success.fill,
                    "border-transparent text-background",
                  ],
                  showWrong && [
                    danger.fill,
                    "border-transparent text-background",
                  ],
                  showQuiet && "border-border text-muted-foreground",
                )}
              >
                {showKey ? (
                  <Check className="size-3.5 stroke-[2.5]" />
                ) : showWrong ? (
                  <X className="size-3.5 stroke-[2.5]" />
                ) : (
                  display + 1
                )}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                <QuizInlineText text={question.options[stored] ?? ""} />
              </span>
              {showKey ? (
                <span
                  className={cn(
                    "shrink-0 pt-0.5 text-xs font-medium",
                    success.text,
                  )}
                >
                  {isSelected ? (
                    <>
                      Your answer<span className="sr-only">, correct</span>
                    </>
                  ) : (
                    "Correct answer"
                  )}
                </span>
              ) : null}
              {showWrong ? (
                <span
                  className={cn(
                    "shrink-0 pt-0.5 text-xs font-medium",
                    danger.text,
                  )}
                >
                  Your answer<span className="sr-only">, wrong</span>
                </span>
              ) : null}
            </button>
          );
        })}
      </fieldset>
      {checked ? (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150",
            isCorrect
              ? [success.border, success.bg]
              : [danger.border, danger.bg],
          )}
        >
          {isCorrect ? (
            <Check
              className={cn("mt-0.5 size-4 shrink-0", success.text)}
              aria-hidden
            />
          ) : (
            <X
              className={cn("mt-0.5 size-4 shrink-0", danger.text)}
              aria-hidden
            />
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <p
              role="status"
              className={cn(
                "text-xs font-semibold",
                isCorrect ? success.text : danger.text,
              )}
            >
              {isCorrect ? "Correct" : "Incorrect"}
            </p>
            <div className="text-sm leading-snug text-foreground">
              <AssistantRichReply text={question.explanation} />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
