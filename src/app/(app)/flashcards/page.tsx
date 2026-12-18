import { FlashcardsManager } from "@/components/flashcards/manage/flashcards-manager";
import { FeaturePageShell } from "@/components/shared/feature-page-shell";
import { getFlashcardsManagePageForUser } from "@/features/flashcards/queries";
import { resolveScopedFolderId } from "@/features/flashcards/scope";
import { getAllFoldersWithPathsForUser } from "@/features/folders/queries";
import { requireSession } from "@/lib/auth/auth";
import { readFlashcardList } from "@/lib/navigation/detail-page-back-link";
import {
  type PageParams,
  pageSearchParams,
} from "@/lib/navigation/page-params";

interface FlashcardsPageProps {
  searchParams: Promise<PageParams>;
}

export default async function FlashcardsPage({
  searchParams,
}: Readonly<FlashcardsPageProps>) {
  const session = await requireSession();
  const params = readFlashcardList(pageSearchParams(await searchParams));
  const folders = await getAllFoldersWithPathsForUser(session.user.id);
  const initialList = {
    ...params,
    folderId: resolveScopedFolderId(folders, params.folderId),
  };
  const initialPageData = await getFlashcardsManagePageForUser(
    session.user.id,
    initialList,
  );

  return (
    <FeaturePageShell title="Flashcards" icon="flashcards">
      <FlashcardsManager
        key={initialList.folderId ?? "all"}
        folders={folders}
        initialList={initialList}
        initialPageData={initialPageData}
      />
    </FeaturePageShell>
  );
}
