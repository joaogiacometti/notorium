"use client";

import { CheckIcon, XIcon } from "@phosphor-icons/react/ssr";
import { type ReactNode, useState } from "react";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import {
  optionDisplayOrder,
  wrongOptionFeedback,
} from "@/components/quizzes/quiz-attempt";
import {
  QuizInlineText,
  QuizOptionMistake,
} from "@/components/quizzes/quiz-inline-text";
import { outcomeStyle, QuizFeedback } from "@/components/quizzes/quiz-outcome";
import type {
  MultipleChoiceQuestion,
  QuizQuestion,
} from "@/features/quizzes/contract";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface QuizQuestionViewProps {
  question: MultipleChoiceQuestion;
  seed: string;
  /** Stored index of the chosen option, if any. */
  selected: number | undefined;
  /** True once the user has checked this question's answer. */
  checked: boolean;
  onSelect: (storedIndex: number) => void;
}

/**
 * One multiple-choice question of an attempt: its stem and the options in this attempt's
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
  const mistake = wrongOptionFeedback(question, selected);
  // Only the check itself animates, not a revisit of a checked question.
  const [checkedOnArrival] = useState(checked);
  const justChecked = checked && !checkedOnArrival;

  return (
    <QuizQuestionSection question={question}>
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
                "flex w-full items-start gap-3 rounded-lg border border-b-[3px] bg-card px-4 py-3.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default sm:text-[15px]",
                !checked && "hover:border-primary/50 hover:bg-muted/50",
                !checked &&
                  isSelected &&
                  "border-primary bg-secondary hover:border-primary hover:bg-secondary",
                showKey && [
                  success.border,
                  success.bg,
                  "text-foreground",
                  isSelected && justChecked && "quiz-option-correct",
                ],
                showWrong && [
                  danger.border,
                  danger.bg,
                  "text-foreground",
                  justChecked && "quiz-option-wrong",
                ],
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
                  <CheckIcon aria-hidden weight="bold" className="size-3.5" />
                ) : showWrong ? (
                  <XIcon aria-hidden weight="bold" className="size-3.5" />
                ) : (
                  display + 1
                )}
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                <QuizInlineText text={question.options[stored] ?? ""} />
                {showWrong && mistake ? (
                  <QuizOptionMistake text={mistake} />
                ) : null}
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
        <QuizFeedback
          style={outcomeStyle(isCorrect ? "correct" : "incorrect")}
          text={question.explanation}
        />
      ) : null}
    </QuizQuestionSection>
  );
}

/**
 * A question's region: its stem, labelling what follows, such as options or
 * an answer box.
 *
 * @example <QuizQuestionSection question={question}>{answerBox}</QuizQuestionSection>
 */
export function QuizQuestionSection({
  question,
  children,
}: Readonly<{ question: QuizQuestion; children: ReactNode }>) {
  return (
    <section
      aria-labelledby={`quiz-question-${question.id}`}
      data-quiz-question
      className="space-y-4"
    >
      <div
        id={`quiz-question-${question.id}`}
        className="text-lg leading-snug font-semibold sm:text-xl"
      >
        <AssistantRichReply text={question.prompt} />
      </div>
      {children}
    </section>
  );
}
