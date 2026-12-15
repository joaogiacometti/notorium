import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";
import { Skeleton } from "@/components/ui/skeleton";

export default function QuizDetailLoading() {
  return (
    <main>
      <PageTopBarSkeleton actionCount={1} />
      <AppPageContainer maxWidth="3xl" className="py-4 sm:py-5">
        {/* Mirrors the player: progress, stem, options, actions, question list. */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
          </div>
          <div className="space-y-4">
            <div className="flex h-14 flex-col justify-center gap-2">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-2/3" />
            </div>
            <div className="space-y-2">
              {[0, 1, 2, 3].map((option) => (
                <Skeleton key={option} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t pt-3">
            <Skeleton className="h-9 w-26" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-15" />
              <Skeleton className="h-9 w-22" />
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((question) => (
              <Skeleton key={question} className="size-8" />
            ))}
          </div>
        </div>
      </AppPageContainer>
    </main>
  );
}
