import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";
import { Skeleton } from "@/components/ui/skeleton";

export default function QuizDetailLoading() {
  return (
    <main>
      <PageTopBarSkeleton />
      <AppPageContainer maxWidth="3xl">
        {/* Mirrors the header, then one question: progress, stem, options, and navigation. */}
        <div className="mb-4 flex items-center justify-between gap-4">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="size-10 shrink-0 rounded-md" />
        </div>
        <div className="space-y-6">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <Skeleton className="h-1.5 flex-1 rounded-full" />
              <Skeleton className="h-4 w-8" />
            </div>
            <Skeleton className="h-14 w-full" />
            <div className="space-y-2">
              {[0, 1, 2, 3].map((option) => (
                <Skeleton key={option} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          </div>
          <div className="flex justify-between border-t pt-4">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-24" />
          </div>
        </div>
      </AppPageContainer>
    </main>
  );
}
