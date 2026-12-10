"use client";

import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import { optionDisplayOrder } from "@/components/quizzes/quiz-attempt";
import { QuizInlineText } from "@/components/quizzes/quiz-inline-text";
import { ProgressBar } from "@/components/shared/progress-bar";
import type { QuizQuestion } from "@/features/quizzes/contract";
import { cn } from "@/lib/utils";

interface QuizQuestionViewProps {
  question: QuizQuestion;
  number: number;
  total: number;
  seed: string;
  /** Stored index of the chosen option, if any. */
  selected: number | undefined;
  onSelect: (storedIndex: number) => void;
}

/**
 * One question of an attempt: its stem and the options in this attempt's
 * order, numbered by the key that picks them. Choosing shows no feedback;
 * results come when the quiz is finished.
 *
 * @example <QuizQuestionView question={q} number={1} total={10} seed={seed} selected={undefined} onSelect={choose} />
 */
export function QuizQuestionView({
  question,
  number,
  total,
  seed,
  selected,
  onSelect,
}: Readonly<QuizQuestionViewProps>) {
  const order = optionDisplayOrder(question.id, question.options.length, seed);
  return (
    <section
      aria-labelledby={`quiz-question-${question.id}`}
      className="space-y-6"
    >
      <div className="flex items-center gap-3">
        <ProgressBar value={number / total} className="flex-1" />
        <p className="text-xs text-muted-foreground tabular-nums">
          <span aria-hidden>
            {number}/{total}
          </span>
          <span className="sr-only">
            Question {number} of {total}
          </span>
        </p>
      </div>
      <div
        id={`quiz-question-${question.id}`}
        className="text-lg leading-relaxed"
      >
        <AssistantRichReply text={question.prompt} />
      </div>
      <fieldset className="space-y-2">
        <legend className="sr-only">Answer options</legend>
        {order.map((stored, display) => {
          const isSelected = selected === stored;
          return (
            <button
              key={stored}
              type="button"
              data-quiz-option
              aria-pressed={isSelected}
              onClick={() => onSelect(stored)}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSelected && "border-primary bg-muted hover:bg-muted",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold tabular-nums text-muted-foreground",
                  isSelected &&
                    "border-primary bg-primary text-primary-foreground",
                )}
              >
                {display + 1}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                <QuizInlineText text={question.options[stored] ?? ""} />
              </span>
            </button>
          );
        })}
      </fieldset>
    </section>
  );
}
