import { redirect } from "next/navigation";
import { FlashcardDetail } from "@/components/flashcards/flashcard-detail";
import { getFlashcardDetailByIdForUser } from "@/features/flashcards/queries";
import { formatFolderPath } from "@/features/folders/paths";
import { requireSession } from "@/lib/auth/auth";
import { resolveFlashcardDetailBackLink } from "@/lib/navigation/detail-page-back-link";

interface FlashcardDetailPageProps {
  params: Promise<{ flashcardId: string }>;
  searchParams: Promise<{ folderId?: string }>;
}

export default async function FlashcardDetailPage({
  params,
  searchParams,
}: Readonly<FlashcardDetailPageProps>) {
  const session = await requireSession();
  const { flashcardId } = await params;
  const returnContext = await searchParams;

  const flashcard = await getFlashcardDetailByIdForUser(
    session.user.id,
    flashcardId,
  );

  const backLink = resolveFlashcardDetailBackLink(returnContext);

  if (!flashcard) {
    redirect(backLink.href);
  }

  return (
    <main>
      <FlashcardDetail
        breadcrumb={{
          parent: {
            label: "Flashcards",
            href: backLink.href,
            icon: "flashcards",
          },
          current: { label: formatFolderPath(flashcard.folderPath) },
        }}
        returnHref={backLink.href}
        flashcard={flashcard}
      />
    </main>
  );
}
