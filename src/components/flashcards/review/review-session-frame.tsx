import type { ReactNode } from "react";

interface ReviewSessionFrameProps {
  /** Left side of the header: the session status text. */
  headerStart: ReactNode;
  /** Right side of the header: assistant, card actions, exit. */
  headerActions: ReactNode;
  /** 0–1; omitted while loading, which draws the empty track. */
  progress?: number;
  children: ReactNode;
  footer: ReactNode;
}

const progressTrackClassName = "h-0.5 w-full shrink-0 bg-border";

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
}: Readonly<ReviewSessionFrameProps>) {
  return (
    <div className="flex h-svh flex-col overflow-hidden bg-background">
      <div className="flex items-center gap-2 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center">{headerStart}</div>
        <div className="flex shrink-0 items-center gap-1">{headerActions}</div>
      </div>
      {progress === undefined ? (
        <div className={progressTrackClassName} />
      ) : (
        <progress
          className={`${progressTrackClassName} appearance-none [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary`}
          value={Math.round(progress * 100)}
          max={100}
          aria-label="Review progress"
        />
      )}

      {/* Phones pin the footer to the bottom, in thumb reach. Wider screens
          center card and footer as one group so the eye doesn't travel
          between them; a long card still keeps the footer stuck in view. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:justify-center-safe">
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-4 sm:flex-none sm:px-6 sm:py-6">
          {children}
        </div>
        <div className="sticky bottom-0 shrink-0 border-t bg-background/95 py-3 sm:border-t-0 sm:pt-0 sm:pb-6">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">{footer}</div>
        </div>
      </div>
    </div>
  );
}
