import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors `NoteDetail` outside zen mode: top-bar actions, the editable title
 * row, and the bordered editor with its toolbar.
 */
export function NoteDetailLoading() {
  return (
    <main>
      <PageTopBarSkeleton actionCount={2} />
      <AppPageContainer
        maxWidth="5xl"
        className="lg:flex lg:h-[calc(100svh-3.5rem)] lg:flex-col lg:overflow-hidden lg:pb-6"
      >
        <div className="min-w-0 space-y-4 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          <div className="flex h-10 min-w-0 items-center px-3">
            <Skeleton className="h-7 w-full max-w-sm" />
          </div>

          <div className="min-w-0 overflow-hidden rounded-lg border border-input bg-card lg:min-h-0 lg:flex-1">
            <div className="h-10.25 border-b bg-muted/50" />
            <div className="min-h-[60svh] space-y-4 px-3 py-2 sm:px-6 lg:min-h-0">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
      </AppPageContainer>
    </main>
  );
}
