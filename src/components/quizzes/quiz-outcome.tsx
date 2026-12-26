import { CheckIcon, MinusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { AssistantRichReply } from "@/components/assistant/assistant-rich-reply";
import type { QuizOutcome } from "@/components/quizzes/quiz-attempt";
import type { IconComponent } from "@/components/shared/icon-component";
import { getStatusToneClasses, type StatusTone } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface OutcomeStyle {
  /** Heading of the feedback shown once a question is checked. */
  label: string;
  /** The question's status in the strip and the results list. */
  status: string;
  tone: StatusTone;
  Icon: IconComponent;
}

const OUTCOME_STYLES: Record<QuizOutcome, OutcomeStyle> = {
  correct: {
    label: "Correct",
    status: "Correct",
    tone: "success",
    Icon: CheckIcon,
  },
  partial: {
    label: "Partly correct",
    status: "Partly correct",
    tone: "warning",
    Icon: MinusIcon,
  },
  incorrect: {
    label: "Incorrect",
    status: "Wrong",
    tone: "danger",
    Icon: XIcon,
  },
  unanswered: {
    label: "Unanswered",
    status: "Unanswered",
    tone: "danger",
    Icon: XIcon,
  },
};

/**
 * Words, color, and icon for a question's outcome, shared by the question
 * strip, the inline feedback, and the results.
 *
 * @example const { status, tone, Icon } = outcomeStyle("partial");
 */
export function outcomeStyle(outcome: QuizOutcome) {
  const style = OUTCOME_STYLES[outcome];
  return { ...style, classes: getStatusToneClasses(style.tone) };
}

interface QuizFeedbackProps {
  /** An outcome's style, or a custom one such as a hint's. */
  style: Pick<OutcomeStyle, "tone" | "Icon" | "label">;
  /** Model Markdown: an explanation or the grader's feedback. */
  text: string;
}

/**
 * The box under a checked question: a status heading over Markdown text.
 *
 * @example <QuizFeedback style={outcomeStyle("correct")} text={explanation} />
 */
export function QuizFeedback({
  style: { tone, Icon, label },
  text,
}: Readonly<QuizFeedbackProps>) {
  const classes = getStatusToneClasses(tone);
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150",
        classes.border,
        classes.bg,
      )}
    >
      <Icon
        weight="bold"
        className={cn("mt-0.5 size-4 shrink-0", classes.text)}
        aria-hidden
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p role="status" className={cn("text-xs font-semibold", classes.text)}>
          {label}
        </p>
        <div className="text-sm leading-snug text-foreground">
          <AssistantRichReply text={text} />
        </div>
      </div>
    </div>
  );
}
