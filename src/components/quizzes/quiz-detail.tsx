"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import {
  DOCUMENT_KIND_ACTIONS,
  runDocumentAction,
} from "@/components/documents/document-kind-actions";
import { RenameDocumentDialog } from "@/components/documents/rename-document-dialog";
import { QuizPlayer } from "@/components/quizzes/quiz-player";
import { DetailPageLayout } from "@/components/shared/detail-page-layout";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  // Plain router so deleting the open quiz leaves the removed route without
  // tripping an active attempt's leave guard.
  const router = useRouter();
  const queryClient = useQueryClient();
  const [, startNavTransition] = useTransition();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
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
        <PageHeader
          title={quiz.title}
          className="items-center"
          actions={
            <QuizActionsMenu
              onRename={() => setRenameOpen(true)}
              onDelete={() => setDeleteOpen(true)}
            />
          }
        />
        <QuizPlayer
          quiz={{ id: quiz.id, title: quiz.title, questions: quiz.questions }}
          folderPath={folderPath}
          initialSeed={initialSeed}
        />
      </DetailPageLayout>

      <RenameDocumentDialog
        kindLabel={DOCUMENT_KIND_ACTIONS.quiz.label}
        title={quiz.title}
        titleSchema={DOCUMENT_KIND_ACTIONS.quiz.titleSchema}
        open={renameOpen}
        onOpenChange={setRenameOpen}
        onRename={(title) =>
          runDocumentAction(
            queryClient,
            () => DOCUMENT_KIND_ACTIONS.quiz.rename(quiz.id, title),
            quiz.folderId,
          )
        }
        onSuccess={() => {
          setRenameOpen(false);
          router.refresh();
        }}
      />
      <DeleteDocumentDialog
        kindLabel={DOCUMENT_KIND_ACTIONS.quiz.label}
        title={quiz.title}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDelete={() =>
          runDocumentAction(
            queryClient,
            () => DOCUMENT_KIND_ACTIONS.quiz.remove(quiz.id),
            quiz.folderId,
          )
        }
        onSuccess={() => {
          setDeleteOpen(false);
          startNavTransition(() => router.push("/"));
        }}
      />
    </>
  );
}

interface QuizActionsMenuProps {
  onRename: () => void;
  onDelete: () => void;
}

function QuizActionsMenu({
  onRename,
  onDelete,
}: Readonly<QuizActionsMenuProps>) {
  // Defer opening the dialog until the menu finishes closing so its focus trap
  // does not steal focus from the rename input.
  const pendingActionRef = useRef<(() => void) | null>(null);
  function openDialog(action: () => void) {
    pendingActionRef.current = action;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-10 shrink-0"
          aria-label="Open quiz actions"
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          const action = pendingActionRef.current;
          if (action) {
            pendingActionRef.current = null;
            event.preventDefault();
            action();
          }
        }}
      >
        <DropdownMenuItem onClick={() => openDialog(onRename)}>
          <Pencil className="size-4" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={() => openDialog(onDelete)}
        >
          <Trash2 className="size-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
