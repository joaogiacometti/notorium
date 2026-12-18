import { redirect } from "next/navigation";
import { FlashcardDetail } from "@/components/flashcards/flashcard-detail";
import { getFlashcardDetailByIdForUser } from "@/features/flashcards/queries";
import { formatFolderPath } from "@/features/folders/paths";
import { requireSession } from "@/lib/auth/auth";
import {
  readFlashcardList,
  resolveFlashcardDetailBackLink,
} from "@/lib/navigation/detail-page-back-link";
import {
  type PageParams,
  pageSearchParams,
} from "@/lib/navigation/page-params";

interface FlashcardDetailPageProps {
  params: Promise<{ flashcardId: string }>;
  searchParams: Promise<PageParams>;
}

export default async function FlashcardDetailPage({
  params,
  searchParams,
}: Readonly<FlashcardDetailPageProps>) {
  const session = await requireSession();
  const { flashcardId } = await params;
  const returnContext = readFlashcardList(pageSearchParams(await searchParams));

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
