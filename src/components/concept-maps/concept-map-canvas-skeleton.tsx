import { Skeleton } from "@/components/ui/skeleton";

/** Holds the canvas's place, with its dock, while the editor loads. */
export function ConceptMapCanvasSkeleton() {
  return (
    <div className="relative h-full" role="status" aria-label="Loading map">
      <Skeleton className="absolute bottom-4 left-1/2 h-11 w-62.5 -translate-x-1/2 rounded-lg sm:w-81.5" />
    </div>
  );
}
