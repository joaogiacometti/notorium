"use client";

import { DocumentDetailActions } from "@/components/documents/document-detail-actions";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import { DetailPageLayout } from "@/components/shared/detail-page-layout";
import type { QuizQuestion } from "@/features/quizzes/contract";

interface QuizDetailProps {
  quiz: {
    id: string;
    folderId: string;
    title: string;
    questions: QuizQuestion[];
  };
  folderPath: string;
  initialSeed: string;
}

/**
 * A quiz's page around its player: title header with rename/delete actions,
 * mirroring notes and files so quizzes can be managed without opening the
 * sidebar tree.
 *
 * @example
 * <QuizDetail quiz={quiz} folderPath="Calculus::Exam 1" initialSeed={seed} />
 */
export function QuizDetail({
  quiz,
  folderPath,
  initialSeed,
}: Readonly<QuizDetailProps>) {
  const parentLabel = folderPath.split("::").at(-1) ?? "";

  return (
    <DetailPageLayout
      breadcrumb={{
        parent: parentLabel
          ? { label: parentLabel, icon: "folder" }
          : undefined,
        current: { label: quiz.title },
      }}
      actions={<DocumentDetailActions kind="quiz" document={quiz} />}
      maxWidth="3xl"
      className="py-4 sm:py-5"
    >
      <QuizPlayer
        quiz={{ id: quiz.id, title: quiz.title, questions: quiz.questions }}
        folderPath={folderPath}
        initialSeed={initialSeed}
      />
    </DetailPageLayout>
  );
}
