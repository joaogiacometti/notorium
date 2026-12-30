"use client";

import { ArrowUUpLeftIcon } from "@phosphor-icons/react/ssr";
import type { ComponentProps } from "react";
import {
  gradeIcons,
  gradeTones,
} from "@/components/flashcards/shared/grade-tones";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Noto } from "@/components/shared/noto";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { LEARN_AHEAD_WINDOW_MS } from "@/features/flashcard-review/constants";
import {
  gradeLabels,
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface ReviewSessionEndProps {
  reviewCount: number;
  recoveredCards: number;
  gradeCounts?: Record<ReviewGrade, number>;
  learningLaterTodayCount?: number;
  nextLearningDueAt?: Date | null;
  onRetry?: () => void;
  isLoadingMoreCards: boolean;
  exiting: boolean;
  canUndoReview: boolean;
  onUndoReview: () => void;
  onExit: () => void;
}

function formatLearningReturnDelay(nextDueAt: Date, now: Date): string {
  // Learning cards become available again once they enter the learn-ahead
  // window, matching when Home and the sidebar count them as due.
  const readyInMs = nextDueAt.getTime() - LEARN_AHEAD_WINDOW_MS - now.getTime();
  const minutes = Math.max(1, Math.ceil(readyInMs / 60_000));
  if (minutes < 60) {
    return minutes === 1 ? "in 1 minute" : `in ${minutes} minutes`;
  }
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "in about 1 hour" : `in about ${hours} hours`;
}

function formatLearningLaterNote(
  count: number,
  nextDueAt: Date | null | undefined,
  now: Date,
): string {
  const delay = nextDueAt ? formatLearningReturnDelay(nextDueAt, now) : null;
  if (count === 1) {
    return delay
      ? `1 learning card returns later today, ${delay}.`
      : "1 learning card returns later today.";
  }
  return delay
    ? `${count} learning cards return later today, starting ${delay}.`
    : `${count} learning cards return later today.`;
}

/**
 * The review page once no card is left: the session summary, a pause while
 * more due cards load, or a retry when they could not. Saves still landing
 * never hold back the summary; only leaving waits for them, on Exit.
 *
 * @example
 * <ReviewSessionEnd reviewCount={3} recoveredCards={0} isLoadingMoreCards={false} exiting={false} canUndoReview onUndoReview={undo} onExit={exit} />
 */
export function ReviewSessionEnd({
  reviewCount,
  recoveredCards,
  gradeCounts,
  learningLaterTodayCount = 0,
  nextLearningDueAt,
  onRetry,
  isLoadingMoreCards,
  exiting,
  canUndoReview,
  onUndoReview,
  onExit,
}: Readonly<ReviewSessionEndProps>) {
  const hasLearningLater = learningLaterTodayCount > 0;
  const learningLaterNote = hasLearningLater
    ? formatLearningLaterNote(
        learningLaterTodayCount,
        nextLearningDueAt,
        new Date(),
      )
    : null;

  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      {canUndoReview ? (
        <Button
          variant="ghost"
          className="absolute top-3 right-4 text-muted-foreground"
          disabled={exiting}
          onClick={onUndoReview}
        >
          <ArrowUUpLeftIcon aria-hidden />
          Undo last review
        </Button>
      ) : null}
      {isLoadingMoreCards ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-8 px-6 text-center"
        >
          <Spinner className="size-6 text-muted-foreground" />
          <span className="sr-only">Loading more cards</span>
          <ExitReviewButton
            variant="outline"
            exiting={exiting}
            onExit={onExit}
          />
        </div>
      ) : onRetry ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-2xl font-bold">Review paused</h1>
          <p role="alert" className="max-w-sm text-muted-foreground">
            We couldn’t load more cards. Check your connection and try again.
          </p>
          <div className="flex gap-2">
            <ExitReviewButton
              variant="outline"
              exiting={exiting}
              onExit={onExit}
            />
            <Button disabled={exiting} onClick={onRetry}>
              Retry
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <Noto
            celebrate={reviewCount > 0}
            className="mb-4 w-56 max-w-full motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:duration-200"
          />
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight">
            {hasLearningLater ? "All caught up for now" : "All caught up"}
          </h1>
          <p role="status" className="mb-6 max-w-sm text-muted-foreground">
            {reviewCount > 0 ? (
              <>
                <span className="block font-semibold text-foreground">
                  {reviewCount} {reviewCount === 1 ? "review" : "reviews"} done.
                </span>
                {recoveredCards ? (
                  <span className="block">
                    You recalled {recoveredCards} tricky{" "}
                    {recoveredCards === 1 ? "card" : "cards"} on a later try.
                  </span>
                ) : null}
                {learningLaterNote ? (
                  <span suppressHydrationWarning className="mt-1 block">
                    {learningLaterNote}
                  </span>
                ) : null}
              </>
            ) : (
              <span suppressHydrationWarning>
                {learningLaterNote ?? "No cards are due here right now."}
              </span>
            )}
          </p>
          {reviewCount > 0 && gradeCounts ? (
            <GradeTally counts={gradeCounts} />
          ) : null}
          <ExitReviewButton size="lg" exiting={exiting} onExit={onExit} />
        </div>
      )}
    </div>
  );
}

/** Leaving waits for saves still landing, so the button shows it is pending. */
function ExitReviewButton({
  exiting,
  onExit,
  ...props
}: Readonly<
  Pick<ComponentProps<typeof Button>, "variant" | "size"> & {
    exiting: boolean;
    onExit: () => void;
  }
>) {
  return (
    <Button
      {...props}
      disabled={exiting}
      aria-busy={exiting || undefined}
      onClick={onExit}
    >
      <AsyncButtonContent pending={exiting} idleLabel="Exit review" />
    </Button>
  );
}

/** The session's ratings at a glance, in the grade buttons' icons and tones. */
function GradeTally({
  counts,
}: Readonly<{ counts: Record<ReviewGrade, number> }>) {
  return (
    <ul
      aria-label="Your ratings"
      className="mb-8 flex flex-wrap justify-center gap-2"
    >
      {reviewGradeValues.map((grade, index) => {
        const Icon = gradeIcons[grade];
        const count = counts[grade];
        return (
          <li
            key={grade}
            style={{ animationDelay: `${120 + index * 70}ms` }}
            className={cn(
              "flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-both",
              !count && "opacity-50",
            )}
          >
            <Icon
              aria-hidden
              weight="bold"
              className={cn(
                "size-4.5",
                getStatusToneClasses(gradeTones[grade]).text,
              )}
            />
            <span className="font-semibold">{count}</span>
            <span className="text-muted-foreground">{gradeLabels[grade]}</span>
          </li>
        );
      })}
    </ul>
  );
}
