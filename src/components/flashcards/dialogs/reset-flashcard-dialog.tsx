"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTransition } from "react";
import { toast } from "sonner";
import { resetFlashcard } from "@/app/actions/flashcards";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import { DocumentInlinePreview } from "@/components/shared/document-inline-preview";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { invalidateFlashcardViews } from "@/lib/client-cache/invalidation";
import type { RichTextDocument } from "@/lib/editor/document";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";

interface ResetFlashcardDialogProps {
  flashcardId: string;
  flashcardFront: RichTextDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReset?: (flashcard: FlashcardEntity) => void;
}

export function ResetFlashcardDialog({
  flashcardId,
  flashcardFront,
  open,
  onOpenChange,
  onReset,
}: Readonly<ResetFlashcardDialogProps>) {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();

  function handleReset() {
    startTransition(async () => {
      const result = await resetFlashcard({ id: flashcardId });
      if (result.success) {
        await invalidateFlashcardViews(queryClient);
        onReset?.(result.flashcard);
        onOpenChange(false);
      } else {
        toast.error(resolveActionErrorMessage(result));
      }
    });
  }

  return (
    <ActionConfirmationDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Reset flashcard"
      description={
        <>
          Are you sure you want to reset{" "}
          <span className="font-semibold text-foreground">
            <DocumentInlinePreview value={flashcardFront} />
          </span>
          ? All review progress will be lost and the card will be treated as
          new.
        </>
      }
      confirmLabel="Reset"
      pendingLabel="Resetting…"
      confirmVariant="default"
      isPending={isPending}
      onConfirm={handleReset}
    />
  );
}
