import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";
import { Skeleton } from "@/components/ui/skeleton";

export default function FlashcardDetailLoading() {
  return (
    <main>
      <PageTopBarSkeleton actionCount={1} />
      <AppPageContainer maxWidth="3xl">
        {/* Mirrors the folder field, then the card: toolbar, Front, Back. */}
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex h-4.75 items-center">
            <Skeleton className="h-4 w-14" />
          </div>
          <Skeleton className="h-9 w-full rounded-md" />
        </div>

        <div className="overflow-hidden rounded-lg border">
          <div className="h-10.25 border-b" />
          <div className="flex flex-col gap-2 p-4 sm:p-6">
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex h-6.5 items-center">
              <Skeleton className="h-5 w-3/4" />
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t bg-muted/50 p-4 sm:p-6">
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex h-13 flex-col justify-around">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          </div>
        </div>
      </AppPageContainer>
    </main>
  );
}
