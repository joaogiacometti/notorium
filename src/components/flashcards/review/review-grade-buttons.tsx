"use client";

import { type CSSProperties, useEffect, useState } from "react";
import {
  gradeIcons,
  gradeTones,
} from "@/components/flashcards/shared/grade-tones";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  gradeLabels,
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface ReviewGradeButtonsProps {
  disabled: boolean;
  onGrade: (grade: ReviewGrade) => void;
}

const gradeHints: Record<ReviewGrade, string> = {
  again: "I couldn’t recall it",
  hard: "I remembered with effort",
  good: "I remembered it",
  easy: "It came to mind right away",
};

// Keep hints off the study surface and never preview scheduling intervals.
export function ReviewGradeButtons({
  disabled,
  onGrade,
}: Readonly<ReviewGradeButtonsProps>) {
  return (
    <TooltipProvider delayDuration={550}>
      <fieldset
        aria-label="Rate your recall"
        className="grid min-w-0 grid-cols-4 gap-2 @lg:gap-3"
      >
        {reviewGradeValues.map((grade, index) => {
          const Icon = gradeIcons[grade];
          const tone = gradeTones[grade];
          return (
            <Tooltip key={grade}>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  data-grade={grade}
                  style={gradeFill(grade)}
                  onClick={() => onGrade(grade)}
                  disabled={disabled}
                  aria-keyshortcuts={String(index + 1)}
                  className="h-16 min-w-0 flex-col gap-1 px-1 shadow-none hover:border-primary/60 hover:bg-muted/50 has-[>svg]:px-1 @lg:h-14 @lg:flex-row @lg:gap-2 @lg:text-base motion-safe:transition-[background-color,border-color,translate] motion-safe:active:translate-y-px"
                >
                  <Icon
                    aria-hidden
                    weight="bold"
                    className={cn("size-5", getStatusToneClasses(tone).text)}
                  />
                  {gradeLabels[grade]}
                </Button>
              </TooltipTrigger>
              <TooltipContent
                side="bottom"
                sideOffset={32}
                collisionPadding={8}
                className="flex items-center gap-2"
              >
                {gradeHints[grade]}
                <Kbd>{index + 1}</Kbd>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </fieldset>
    </TooltipProvider>
  );
}

// The exit styles in globals.css paint the pressed button and stamp with it.
function gradeFill(grade: ReviewGrade): CSSProperties {
  return {
    "--grade-fill": `var(--intent-${gradeTones[grade]}-fill)`,
  } as CSSProperties;
}

/**
 * Covers the card it is placed in. Shown only in the snapshot of the card
 * leaving after a grade, so it can't sit with the buttons: on phones they are
 * outside the card. Render it only while the grade buttons show: the exit
 * captures the next card too, and a stamp there would linger over it.
 *
 * @example
 * <div className="relative">{content}<ReviewGradeStamps /></div>
 */
export function ReviewGradeStamps() {
  return reviewGradeValues.map((grade) => {
    const Icon = gradeIcons[grade];
    return (
      <span
        key={grade}
        aria-hidden
        data-grade={grade}
        style={gradeFill(grade)}
        className="review-grade-stamp pointer-events-none absolute inset-0 z-raised items-center justify-center"
      >
        <span className="flex -rotate-6 items-center gap-2 rounded-lg border-2 border-current bg-card px-5 py-2.5 text-2xl font-extrabold tracking-wide uppercase">
          <Icon aria-hidden weight="bold" className="size-7" />
          {gradeLabels[grade]}
        </span>
      </span>
    );
  });
}

/** Announces the grade; the card's exit is what shows it. */
export function RatingFeedback({ grade }: Readonly<{ grade: ReviewGrade }>) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return (
    <span role="status" className="sr-only">
      Rated {gradeLabels[grade]}
    </span>
  );
}
