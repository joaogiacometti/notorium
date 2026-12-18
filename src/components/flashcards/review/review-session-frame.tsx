"use client";

import type { ReactNode } from "react";
import { ProgressBar } from "@/components/shared/progress-bar";
import { cn } from "@/lib/utils";

interface ReviewSessionFrameProps {
  /** Left side of the header: the session status text. */
  headerStart: ReactNode;
  /** Right side of the header: assistant, card actions, exit. */
  headerActions: ReactNode;
  /** 0–1; omitted while loading, which draws the empty track. */
  progress?: number;
  children: ReactNode;
  footer: ReactNode;
  editing?: boolean;
  /** Laid over the card: its material on phones, all of it from `sm`. */
  cardOverlay?: ReactNode;
  /** Ink over the whole page, with its toolbar floating at the bottom. */
  scratchpad?: ReactNode;
}

const progressTrackClassName = "h-1 w-full shrink-0 bg-border";
const scrollerClassName = "min-h-0 overflow-x-hidden overflow-y-auto";

/**
 * The review page layout, shared by the live session and its loading state so
 * the skeleton can't drift from the real frame.
 *
 * @example
 * <ReviewSessionFrame headerStart="1 due" headerActions={exit} progress={0.5} footer={buttons}>…</ReviewSessionFrame>
 */
export function ReviewSessionFrame({
  headerStart,
  headerActions,
  progress,
  children,
  footer,
  editing = false,
  cardOverlay,
  scratchpad,
}: Readonly<ReviewSessionFrameProps>) {
  return (
    <div
      data-review-session=""
      className={cn(
        // Relative: the scratchpad's ink layer fills the page.
        "relative flex h-svh flex-col overflow-hidden bg-background",
        // Pen and touch draw instead of scrolling or selecting text.
        scratchpad && "touch-none select-none",
      )}
    >
      <div className="flex items-center gap-2 bg-card px-4 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center">{headerStart}</div>
        <div className="flex shrink-0 items-center gap-1">{headerActions}</div>
      </div>
      {progress === undefined ? (
        <div className={progressTrackClassName} />
      ) : (
        <ProgressBar
          className={`${progressTrackClassName} rounded-none`}
          fillClassName="rounded-none bg-primary"
          value={progress}
          label="Review progress"
        />
      )}

      {/* Only the material scrolls. The controls keep their place even when
          images load or an answer is longer than the viewport. */}
      <div
        className={cn(
          "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col justify-center p-3 sm:p-6",
          // Room for the scratchpad toolbar below the card's controls.
          scratchpad && "pb-20 sm:pb-20",
        )}
      >
        <div
          data-review-card={editing ? undefined : ""}
          className={cn(
            "relative flex min-h-0 flex-col",
            // Opaque on phones too: the leaving snapshot must hide the next card.
            !editing &&
              "max-sm:flex-1 max-sm:gap-4 max-sm:bg-background sm:overflow-hidden sm:rounded-lg sm:border sm:border-b-4 sm:bg-card",
          )}
        >
          {editing ? (
            <div className={cn(scrollerClassName, "p-1")}>{children}</div>
          ) : (
            // On phones the card holds only the material, so the overlay
            // covers it here; from `sm` it covers the card with its controls.
            <div className="flex min-h-0 flex-col max-sm:relative max-sm:my-auto max-sm:overflow-hidden max-sm:rounded-lg max-sm:border max-sm:border-b-4 max-sm:bg-card sm:flex-auto">
              <div className={cn(scrollerClassName, "flex-auto")}>
                {children}
              </div>
              {cardOverlay}
            </div>
          )}
          <div
            className={cn(
              "@container shrink-0",
              editing ? "pt-4" : "sm:border-t sm:px-6 sm:py-5",
            )}
          >
            {footer}
          </div>
        </div>
      </div>
      {scratchpad}
    </div>
  );
}
