import { ReaderBodySkeleton } from "@/components/reader/reader-body-skeleton";
import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBarSkeleton } from "@/components/shared/page-top-bar";

export default function FileDetailLoading() {
  return (
    <main>
      <PageTopBarSkeleton actionCount={2} />
      <AppPageContainer
        maxWidth="7xl"
        className="flex h-[calc(100dvh-3.5rem)] flex-col gap-2 overflow-hidden px-0 pt-2 pb-0 sm:gap-3 sm:pt-3 sm:pb-4 lg:pb-6"
      >
        <ReaderBodySkeleton />
      </AppPageContainer>
    </main>
  );
}
