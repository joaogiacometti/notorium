import { ReviewSessionFrame } from "@/components/flashcards/review/review-session-frame";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Review page skeleton: the session frame with an unrevealed card, so header
 * actions, folder label, Front face, and Show answer land where they will be.
 */
export function ReviewSessionLoading() {
  return (
    <div className="contents" data-testid="review-session-loading">
      <ReviewSessionFrame
        headerStart={<Skeleton className="h-4 w-40" />}
        headerActions={
          <>
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
          </>
        }
        footer={<Skeleton className="h-12 w-full sm:h-14" />}
      >
        <div className="mb-3 flex h-4 items-center">
          <Skeleton className="h-3 w-24" />
        </div>
        <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 sm:p-6">
          <div className="flex h-4 items-center">
            <Skeleton className="h-3 w-10" />
          </div>
          <div className="flex h-7.5 items-center">
            <Skeleton className="h-6 w-3/4" />
          </div>
        </div>
      </ReviewSessionFrame>
    </div>
  );
}
