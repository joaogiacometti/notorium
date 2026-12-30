"use client";

import { QuestionIcon } from "@phosphor-icons/react/ssr";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import type { QuizAnswerGrade } from "@/components/quizzes/quiz-attempt";
import { outcomeStyle, QuizFeedback } from "@/components/quizzes/quiz-outcome";
import { QuizQuestionSection } from "@/components/quizzes/quiz-question-view";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { ShortAnswerQuestion } from "@/features/quizzes/contract";
import { LIMITS } from "@/lib/config/limits";
import { splitDollarMath } from "@/lib/math/dollar-math";

interface QuizWrittenQuestionViewProps {
  question: ShortAnswerQuestion;
  /** The text in the answer box. */
  answer: string;
  /** The latest grade, if any try was checked. */
  grade: QuizAnswerGrade | undefined;
  /** Locks the box and shows the model answer: a correct try or Show answer. */
  closed: boolean;
  grading: boolean;
  onChange: (text: string) => void;
}

/**
 * One written question of an attempt: its stem and an answer box, checked
 * with Ctrl/⌘ + Enter through the quiz shortcuts. A try that misses shows
 * the grader's hint and keeps the box open for another; once a try is correct
 * or the user shows the answer, the box locks and the model answer and
 * explanation appear.
 *
 * @example <QuizWrittenQuestionView question={q} answer={text} grade={undefined} grading={false} onChange={setText} />
 */
export function QuizWrittenQuestionView({
  question,
  answer,
  grade,
  closed,
  grading,
  onChange,
}: Readonly<QuizWrittenQuestionViewProps>) {
  const answerId = `quiz-answer-${question.id}`;
  const hasMath =
    !closed && splitDollarMath(answer).some((part) => part.kind === "math");
  return (
    <QuizQuestionSection question={question}>
      <Field>
        <FieldLabel htmlFor={answerId} className="sr-only">
          Your answer
        </FieldLabel>
        <Textarea
          id={answerId}
          data-quiz-answer
          value={answer}
          placeholder="Write your answer…"
          maxLength={LIMITS.quizWrittenAnswerMaxChars}
          readOnly={closed || grading}
          rows={4}
          className="resize-y text-sm sm:text-[15px]"
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      {hasMath ? (
        <output
          aria-label="Math preview"
          className="block space-y-1 rounded-lg border bg-muted/30 px-3.5 py-2.5 text-sm"
        >
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Preview
          </p>
          <AssistantRichReply text={answer} />
        </output>
      ) : null}
      {grade ? <WrittenGradeFeedback grade={grade} closed={closed} /> : null}
      {closed ? <WrittenAnswerKey question={question} /> : null}
    </QuizQuestionSection>
  );
}

// Before the question closes, a miss reads as a hint to try again.
function WrittenGradeFeedback({
  grade,
  closed,
}: Readonly<{ grade: QuizAnswerGrade; closed: boolean }>) {
  const style = outcomeStyle(grade.verdict);
  return (
    <QuizFeedback
      style={
        closed
          ? style
          : {
              tone: "info",
              Icon: QuestionIcon,
              label: `${style.label}, try again`,
            }
      }
      text={grade.feedback}
    />
  );
}

/** The model answer and explanation, shown once a written question closes. */
export function WrittenAnswerKey({
  question,
}: Readonly<{ question: ShortAnswerQuestion }>) {
  return (
    <div className="space-y-3 rounded-lg border bg-muted/40 px-3.5 py-2.5 text-sm leading-snug motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150">
      <div className="space-y-0.5">
        <p className="text-xs font-semibold text-muted-foreground">
          Model answer
        </p>
        <AssistantRichReply text={question.modelAnswer} />
      </div>
      <div className="space-y-0.5">
        <p className="text-xs font-semibold text-muted-foreground">Why</p>
        <AssistantRichReply text={question.explanation} />
      </div>
    </div>
  );
}
