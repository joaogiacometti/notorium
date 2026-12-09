import { FlashcardsPageClient } from "@/components/flashcards/flashcards-page-client";
import { FeaturePageShell } from "@/components/shared/feature-page-shell";
import { getFlashcardsManagePageForUser } from "@/features/flashcards/queries";
import { resolveScopedFolderId } from "@/features/flashcards/scope";
import { resolveFlashcardManageFilter } from "@/features/flashcards/validation";
import { getAllFoldersWithPathsForUser } from "@/features/folders/queries";
import { requireSession } from "@/lib/auth/auth";
import { resolvePageSize } from "@/lib/pagination/page-size";

interface FlashcardsPageProps {
  searchParams: Promise<{
    folderId?: string;
    search?: string;
    pageSize?: string;
    filter?: string;
  }>;
}

export default async function FlashcardsPage({
  searchParams,
}: Readonly<FlashcardsPageProps>) {
  const session = await requireSession();
  const { folderId, search, pageSize, filter } = await searchParams;
  const initialPageSize = resolvePageSize(pageSize);
  const initialSearch = search?.trim();
  const initialFilter = resolveFlashcardManageFilter(filter);
  const folders = await getAllFoldersWithPathsForUser(session.user.id);
  const scopedFolderId = resolveScopedFolderId(folders, folderId);

  const initialManagePageData = await getFlashcardsManagePageForUser(
    session.user.id,
    {
      pageIndex: 0,
      pageSize: initialPageSize,
      folderId: scopedFolderId,
      search: initialSearch,
      filter: initialFilter,
    },
  );

  return (
    <FeaturePageShell title="Flashcards" icon="layers-3">
      {/* The top bar shows the title as a breadcrumb; this is the page's h1. */}
      <h1 className="sr-only">Flashcards</h1>
      <FlashcardsPageClient
        scopedFolderId={scopedFolderId}
        initialSearch={initialSearch}
        initialFilter={initialFilter}
        initialPageSize={initialPageSize}
        folders={folders}
        initialManagePageData={initialManagePageData}
      />
    </FeaturePageShell>
  );
}
