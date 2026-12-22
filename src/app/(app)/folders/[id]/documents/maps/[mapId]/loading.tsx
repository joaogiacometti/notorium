import { ConceptMapCanvasSkeleton } from "@/components/concept-maps/concept-map-canvas-skeleton";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";

export default function ConceptMapLoading() {
  return (
    <main>
      <PageTopBarSkeleton actionCount={2} />
      <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
        <div className="min-h-0 flex-1">
          <ConceptMapCanvasSkeleton />
        </div>
      </div>
    </main>
  );
}
