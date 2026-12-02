import { FlashcardsManagerTableSkeleton } from "@/components/flashcards/manage/flashcards-manager-table";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route loading state for the manage view. Mirrors `FlashcardsManager`: the
 * search and Create row, the folder and card filter row, then the table.
 */
export function FlashcardsManageLoading() {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
      data-testid="flashcards-manage-loading"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 min-w-0 flex-1" />
          <Skeleton className="size-9 sm:w-40" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 min-w-0 max-w-xs flex-1" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-card">
        <FlashcardsManagerTableSkeleton />
      </div>
    </div>
  );
}
