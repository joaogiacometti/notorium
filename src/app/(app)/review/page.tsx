import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { getFlashcardReviewStateForUser } from "@/features/flashcard-review/queries";
import { resolveScopedFolderId } from "@/features/flashcards/scope";
import { getAllFoldersWithPathsForUser } from "@/features/folders/queries";
import { requireSession } from "@/lib/auth/auth";
import { LIMITS } from "@/lib/config/limits";
import {
  type PageParams,
  pageSearchParams,
} from "@/lib/navigation/page-params";

interface ReviewPageProps {
  searchParams: Promise<PageParams>;
}

export default async function ReviewPage({
  searchParams,
}: Readonly<ReviewPageProps>) {
  const session = await requireSession();
  const folderId =
    pageSearchParams(await searchParams).get("folderId") ?? undefined;
  const folders = await getAllFoldersWithPathsForUser(session.user.id);
  const scopedFolderId = resolveScopedFolderId(folders, folderId);

  const initialState = await getFlashcardReviewStateForUser(
    session.user.id,
    session.user.timeZone,
    { folderId: scopedFolderId, limit: LIMITS.reviewDueLimitDefault },
  );

  // With nothing due the session opens on its caught-up state, so the
  // sidebar's Review always lands somewhere that says so.
  return (
    <FlashcardReviewSession
      key={scopedFolderId ?? "all"}
      initialState={initialState}
      folders={folders}
      folderId={scopedFolderId}
      timeZone={session.user.timeZone}
    />
  );
}
