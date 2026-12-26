import { FlashcardsManagerTableSkeleton } from "@/components/flashcards/manage/flashcards-manager-table";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route loading state for the card list. Mirrors `FlashcardsManager`: the
 * single-row desktop toolbar (wrapping on phones), then the frameless list.
 */
export function FlashcardsManageLoading() {
  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
      data-testid="flashcards-manage-loading"
    >
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        <Skeleton className="order-1 h-9 min-w-0 flex-1" />
        <Skeleton className="order-2 h-9 w-24 shrink-0 sm:w-38 md:order-5" />
        <div className="order-3 flex w-full items-center gap-2 md:contents">
          <Skeleton className="h-9 min-w-0 flex-1 md:order-2 md:w-35 md:flex-initial" />
          <Skeleton className="h-9 w-28.5 shrink-0 md:order-3" />
          <Skeleton className="ml-auto size-9 shrink-0 lg:w-25.5 md:order-4 md:ml-0" />
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <FlashcardsManagerTableSkeleton />
      </div>
    </div>
  );
}
