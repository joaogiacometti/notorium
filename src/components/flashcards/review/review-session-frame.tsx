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
}

const progressTrackClassName = "h-1 w-full shrink-0 bg-border";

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
}: Readonly<ReviewSessionFrameProps>) {
  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background">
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
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col justify-center p-3 sm:p-6">
        <div
          data-review-card={editing ? undefined : ""}
          className={cn(
            "relative flex min-h-0 flex-col",
            !editing &&
              "flex-auto overflow-hidden rounded-lg border border-b-4 bg-card sm:flex-initial",
          )}
        >
          <div
            className={cn(
              "min-h-0 overflow-x-hidden overflow-y-auto",
              editing ? "p-1" : "flex-auto",
            )}
          >
            {children}
          </div>
          <div
            className={cn(
              "@container shrink-0",
              editing ? "pt-4" : "border-t px-4 py-3 sm:px-6 sm:py-5",
            )}
          >
            {footer}
          </div>
        </div>
      </div>
    </div>
  );
}
