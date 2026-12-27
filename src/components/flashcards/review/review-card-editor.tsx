"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { editFlashcard } from "@/app/actions/flashcards";
import { useActiveFlashcardEditor } from "@/components/assistant/use-active-flashcard-editor";
import { useFlashcardDialogState } from "@/components/flashcards/dialogs/use-flashcard-dialog-state";
import { getEditFlashcardFormValues } from "@/components/flashcards/shared/edit-flashcard-form-values";
import { FlashcardCardEditor } from "@/components/flashcards/shared/flashcard-card-editor";
import {
  FlashcardFolderField,
  useFlashcardFolderPicker,
} from "@/components/flashcards/shared/flashcard-folder-field";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { UnsavedChangesDialog } from "@/components/shared/unsaved-changes-dialog";
import { useShortcutsDialogOpen } from "@/components/shortcuts/shortcuts-suspension-context";
import { Button } from "@/components/ui/button";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import type { FlashcardEntity } from "@/features/flashcards/types";
import {
  type FlashcardFormValues,
  flashcardFormSchema,
} from "@/features/flashcards/validation";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";

type ReviewCard = FlashcardReviewState["cards"][number];

interface ReviewCardEditorProps {
  card: ReviewCard;
  onSaved: (flashcard: FlashcardEntity) => void | Promise<void>;
  onClose: () => void;
  /** Lays the card out in the session: content area plus footer actions. */
  renderSession: (content: ReactNode, footer: ReactNode) => ReactNode;
}

const formId = "form-review-edit-flashcard";

/**
 * Edits the session's current card in place, with the same card editor as the
 * detail page. Staying in the page (not a dialog) keeps the assistant usable.
 *
 * @example <ReviewCardEditor card={card} onSaved={apply} onClose={stop} renderSession={layout} />
 */
export function ReviewCardEditor({
  card,
  onSaved,
  onClose,
  renderSession,
}: Readonly<ReviewCardEditorProps>) {
  const [initialValues] = useState(() => getEditFlashcardFormValues(card));
  const [pendingUploads, setPendingUploads] = useState(0);
  const form = useForm<FlashcardFormValues>({
    resolver: zodResolver(flashcardFormSchema),
    defaultValues: initialValues,
  });
  const session = useFlashcardDialogState({
    mode: "edit",
    open: true,
    onOpenChange: (open) => !open && onClose(),
    values: initialValues,
    form,
    onSubmitAction: (values) => editFlashcard({ ...values, id: card.id }),
    onSuccess: async (flashcard) => {
      if (flashcard) {
        await onSaved(flashcard);
        toast.success("Flashcard saved.");
      }
    },
    getSuccessValues: (values) => values,
    closeOnSuccess: true,
  });
  const { folders, foldersLoading, handleCreateFolder } =
    useFlashcardFolderPicker(form);
  const isUploading = pendingUploads > 0;
  const review = useActiveFlashcardEditor({
    form,
    enabled: true,
    lastPart: card.lastPart,
    folders,
    foldersLoading,
    blocked: session.isSubmitting || isUploading,
  });
  const shortcutsSuspended = useShortcutsDialogOpen();
  const saveBlocked = session.isSubmitting || isUploading || review.blocked;
  const save = form.handleSubmit(async (values) => {
    if (!saveBlocked) await session.handleSubmit(values);
  });

  useEscapeLayer({
    enabled:
      !shortcutsSuspended &&
      !session.discardDialogOpen &&
      !session.isSubmitting,
    tier: "mode",
    onEscape: () => session.handleOpenChange(false),
  });

  const content = (
    <form inert={session.isSubmitting} id={formId} onSubmit={save}>
      <div className="mb-4 min-w-0">
        <FlashcardFolderField
          form={form}
          id={`${formId}-folder`}
          folders={folders}
          foldersLoading={foldersLoading}
          onCreateFolder={handleCreateFolder}
          review={review}
          reviewDisabled={session.isSubmitting || isUploading}
          disabled={session.isSubmitting}
        />
      </div>
      <FlashcardCardEditor
        form={form}
        idPrefix={formId}
        review={review}
        reviewDisabled={session.isSubmitting || isUploading}
        frontError={
          session.isDuplicateFront ? session.duplicateFrontMessage : null
        }
        lastPart={card.lastPart}
        onCtrlEnter={() => void save()}
        onImageUploadPendingChange={(_side, pending) =>
          setPendingUploads((count) =>
            pending ? count + 1 : Math.max(0, count - 1),
          )
        }
      />
    </form>
  );

  const footer = (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        variant="ghost"
        size="lg"
        onClick={() => session.handleOpenChange(false)}
        disabled={session.isSubmitting}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form={formId}
        size="lg"
        disabled={saveBlocked}
        aria-busy={session.isSubmitting || undefined}
        aria-keyshortcuts="Control+Enter Meta+Enter"
      >
        <AsyncButtonContent pending={session.isSubmitting} idleLabel="Save" />
      </Button>
    </div>
  );

  return (
    <>
      {renderSession(content, footer)}
      <UnsavedChangesDialog
        open={session.discardDialogOpen}
        onOpenChange={session.handleKeepEditing}
        onDiscard={session.handleDiscardChanges}
      />
    </>
  );
}
