import { redirect } from "next/navigation";
import { RememberLastDocument } from "@/components/documents/remember-last-document";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import { DetailPageLayout } from "@/components/shared/detail-page-layout";
import { getFolderPathForUser } from "@/features/folders/queries";
import { getQuizByIdForUser } from "@/features/quizzes/queries";
import { requireSession } from "@/lib/auth/auth";
import { getDocumentDetailHref } from "@/lib/navigation/detail-page-back-link";

interface QuizPageProps {
  params: Promise<{ id: string; quizId: string }>;
}

export default async function QuizPage({ params }: Readonly<QuizPageProps>) {
  const session = await requireSession();
  const { id, quizId } = await params;
  const [quiz, folderPath] = await Promise.all([
    getQuizByIdForUser(session.user.id, quizId),
    getFolderPathForUser(session.user.id, id),
  ]);

  if (!quiz) {
    redirect("/");
  }

  if (quiz.folderId !== id) {
    redirect(
      getDocumentDetailHref({
        kind: "quiz",
        folderId: quiz.folderId,
        id: quiz.id,
      }),
    );
  }

  return (
    <main>
      <RememberLastDocument kind="quiz" id={quiz.id} />
      <DetailPageLayout
        breadcrumb={{
          parent: {
            label: folderPath.split("::").at(-1) ?? "",
            icon: "folder",
          },
          current: { label: quiz.title },
        }}
        maxWidth="3xl"
      >
        {/* The breadcrumb shows the title; the question keeps the focus. */}
        <h1 className="sr-only">{quiz.title}</h1>
        <QuizPlayer
          quiz={{ id: quiz.id, title: quiz.title, questions: quiz.questions }}
          folderPath={folderPath}
          // A new option order on every visit; retakes reshuffle client-side.
          initialSeed={crypto.randomUUID()}
        />
      </DetailPageLayout>
    </main>
  );
}
