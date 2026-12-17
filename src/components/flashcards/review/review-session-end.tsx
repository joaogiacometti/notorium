"use client";

import { Loader2, Undo2 } from "lucide-react";
import type { ComponentProps } from "react";
import {
  gradeIcons,
  gradeTones,
} from "@/components/flashcards/shared/grade-tones";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Noto } from "@/components/shared/noto";
import { Button } from "@/components/ui/button";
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
  onRetry?: () => void;
  isLoadingMoreCards: boolean;
  isPending: boolean;
  exiting: boolean;
  canUndoReview: boolean;
  onUndoReview: () => void;
  onExit: () => void;
}

/**
 * The review page once no card is left: the session summary, a pause while
 * more due cards load, or a retry when they could not. Saves still landing
 * never hold back the summary; only leaving waits for them, on Exit.
 *
 * @example
 * <ReviewSessionEnd reviewCount={3} recoveredCards={0} isLoadingMoreCards={false} isPending={false} exiting={false} canUndoReview onUndoReview={undo} onExit={exit} />
 */
export function ReviewSessionEnd({
  reviewCount,
  recoveredCards,
  gradeCounts,
  onRetry,
  isLoadingMoreCards,
  isPending,
  exiting,
  canUndoReview,
  onUndoReview,
  onExit,
}: Readonly<ReviewSessionEndProps>) {
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      {canUndoReview ? (
        <Button
          variant="ghost"
          className="absolute top-3 right-4 text-muted-foreground"
          disabled={isPending || exiting}
          aria-busy={isPending || undefined}
          onClick={onUndoReview}
        >
          <AsyncButtonContent
            pending={isPending}
            idleLabel="Undo last review"
            idleIcon={<Undo2 aria-hidden className="size-4" />}
          />
        </Button>
      ) : null}
      {isLoadingMoreCards ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-8 px-6 text-center"
        >
          <Loader2
            aria-hidden="true"
            className="size-6 text-muted-foreground motion-safe:animate-spin"
          />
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
            All caught up
          </h1>
          <p role="status" className="mb-6 max-w-sm text-muted-foreground">
            {reviewCount > 0 ? (
              <>
                <span className="block font-semibold text-foreground">
                  {reviewCount} {reviewCount === 1 ? "review" : "reviews"} done.
                </span>
                {recoveredCards
                  ? `You recalled ${recoveredCards} tricky ${recoveredCards === 1 ? "card" : "cards"} on a later try.`
                  : null}
              </>
            ) : (
              "No cards are due here right now."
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
              className={cn(
                "size-4",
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
