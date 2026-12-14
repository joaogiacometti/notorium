import { Skeleton } from "@/components/ui/skeleton";

/**
 * A reader's toolbar and page while the reader loads, for the file page's
 * loading state and the reader's own code download alike.
 *
 * @example <ReaderBodySkeleton />
 */
export function ReaderBodySkeleton() {
  return (
    // The reader's gap between toolbar and page.
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <Skeleton className="order-last h-14 w-full rounded-md sm:order-first sm:h-9" />
      <Skeleton className="min-h-0 flex-1 rounded-md" />
    </div>
  );
}
