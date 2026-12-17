"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  DraftedCardList,
  DraftedCardsError,
  useDraftedCardSave,
  withRowKept,
} from "@/components/flashcards/shared/drafted-card-list";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TriageSuggestion } from "@/features/flashcard-triage/contract";
import type { CreateFlashcardsResult } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { formatFolderPath } from "@/features/folders/paths";
import { invalidateFlashcardViews } from "@/lib/client-cache/invalidation";

interface TriageSplitDialogProps {
  rewrite: Extract<TriageSuggestion, { kind: "rewrite" }>;
  /** The drafted cards as the user left them; Edit changes one. */
  drafts: readonly FlashcardFormValues[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Open one draft in the full editor; saving it updates `drafts`. */
  onEdit: (index: number) => void;
  /** Create the kept drafts and archive the old card, in one write. */
  onSave: (cards: FlashcardFormValues[]) => Promise<CreateFlashcardsResult>;
  onSaved: () => void;
}

/**
 * Review of a rewrite that splits one card into several: every drafted card
 * at once, each kept or left out, then created together while the old card
 * is archived. A draft that needs changes opens in the full editor. If any
 * card cannot be created, nothing is saved and its row says why.
 *
 * @example
 * <TriageSplitDialog rewrite={rewrite} drafts={drafts} open ... />
 */
export function TriageSplitDialog({
  rewrite,
  drafts,
  open,
  onOpenChange,
  onEdit,
  onSave,
  onSaved,
}: Readonly<TriageSplitDialogProps>) {
  const queryClient = useQueryClient();
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set());
  const batch = useDraftedCardSave({
    drafts,
    leftOut,
    save: onSave,
    // Closed first: the refresh need not wait on this dialog's queries.
    onSaved: async (cards) => {
      toast.success(
        cards.length === 1
          ? "Flashcard rewritten."
          : `Split into ${cards.length} cards.`,
      );
      onSaved();
      await invalidateFlashcardViews(queryClient);
    },
  });
  const { saving } = batch;

  function toggle(index: number, keep: boolean) {
    setLeftOut((current) => withRowKept(current, index, keep));
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90svh] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{`Split into ${drafts.length} cards`}</DialogTitle>
          <DialogDescription>
            {`Replaces “${rewrite.card.frontText}” in ${formatFolderPath(rewrite.card.folderPath)}, which is archived when they're created.`}
          </DialogDescription>
        </DialogHeader>
        {/* `contents` keeps the list and footer in the dialog's own layout. */}
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            void batch.createChosen();
          }}
        >
          <DraftedCardList
            drafts={drafts}
            leftOut={leftOut}
            onKeepChange={toggle}
            onEdit={onEdit}
            errors={batch.errors}
            disabled={saving}
            replaces={[rewrite.card.id]}
            className="-mx-6 min-h-0 flex-1 overflow-y-auto border-y *:px-6"
          />
          <DraftedCardsError error={batch.error} />
          <FormDialogFooter
            pending={saving}
            idleLabel={batch.createLabel}
            disabled={batch.kept === 0}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
