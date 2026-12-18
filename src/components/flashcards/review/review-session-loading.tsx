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
        headerStart={<Skeleton className="h-7 w-16 sm:w-40" />}
        headerActions={
          // Assistant, Draw, card actions, and exit.
          <>
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
            <Skeleton className="size-9" />
          </>
        }
        footer={<Skeleton className="h-16 w-full @lg:h-14" />}
      >
        <div className="flex flex-col sm:min-h-full">
          <div className="flex items-center border-b px-4 py-3 sm:px-6 sm:py-4">
            <Skeleton className="h-5 w-24" />
          </div>
          <div className="flex min-h-48 flex-auto flex-col justify-center gap-3 p-4 sm:min-h-72 sm:p-6">
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex h-8 sm:h-9 items-center">
              <Skeleton className="h-6 w-3/4" />
            </div>
          </div>
        </div>
      </ReviewSessionFrame>
    </div>
  );
}
