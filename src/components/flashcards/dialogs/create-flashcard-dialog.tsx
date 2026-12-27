"use client";

import { useWatch } from "react-hook-form";
import {
  CreateFlashcardForm,
  type SubmitLabels,
} from "@/components/flashcards/dialogs/create-flashcard-form";
import { FlashcardEditorDialogContent } from "@/components/flashcards/dialogs/flashcard-editor-dialog-content";
import {
  type FlashcardDraft,
  useCreateFlashcardForm,
} from "@/components/flashcards/dialogs/use-create-flashcard-form";
import { UnsavedChangesDialog } from "@/components/shared/unsaved-changes-dialog";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import type { ActionResult } from "@/lib/server/server-action-errors";

interface CreateFlashcardDialogProps {
  folderId?: string;
  trigger?: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (flashcard: FlashcardEntity) => void;
  /** Starts the form from a drafted card instead of an empty one. */
  draft?: FlashcardDraft;
  /** Cards the draft replaces, left out of the similar-card hint. */
  replaces?: readonly string[];
  title?: string;
  /**
   * Saves the form instead of creating a card, as a triage merge does;
   * `onCreated` then receives the saved card.
   */
  save?: (
    values: FlashcardFormValues,
  ) => Promise<ActionResult<{ flashcard?: FlashcardEntity }>>;
  submitLabels?: SubmitLabels;
}

export function CreateFlashcardDialog({
  folderId,
  trigger,
  open,
  onOpenChange,
  onCreated,
  draft,
  replaces,
  title = "Create flashcard",
  save,
  submitLabels,
}: Readonly<CreateFlashcardDialogProps>) {
  const { folders, foldersLoading, form, dialog, handleCreateFolder } =
    useCreateFlashcardForm({
      open,
      onOpenChange,
      onCreated,
      folderId,
      draft,
      save,
    });

  const hasPicture =
    useWatch({ control: form.control, name: "occlusion" }) !== null;

  return (
    <>
      <Dialog open={open} onOpenChange={dialog.handleOpenChange}>
        {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
        <FlashcardEditorDialogContent title={title} wide={hasPicture}>
          <CreateFlashcardForm
            open={open}
            form={form}
            formId="form-create-flashcard"
            editorResetVersion={dialog.editorResetVersion}
            folders={folders}
            foldersLoading={foldersLoading}
            onCreateFolder={handleCreateFolder}
            onSubmit={dialog.handleSubmit}
            isSubmitting={dialog.isSubmitting}
            isSaved={dialog.isSaved}
            duplicateFrontMessage={
              dialog.isDuplicateFront ? dialog.duplicateFrontMessage : null
            }
            submitLabels={submitLabels}
            replaces={replaces}
            onTypeChange={draft ? undefined : dialog.handleTypeChange}
            keepOptions={
              draft
                ? undefined
                : {
                    keepFrontAfterSubmit: dialog.keepFrontAfterSubmit,
                    onKeepFrontAfterSubmitChange:
                      dialog.setKeepFrontAfterSubmit,
                    keepBackAfterSubmit: dialog.keepBackAfterSubmit,
                    onKeepBackAfterSubmitChange: dialog.setKeepBackAfterSubmit,
                  }
            }
          />
        </FlashcardEditorDialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={dialog.discardDialogOpen}
        onOpenChange={dialog.handleKeepEditing}
        onDiscard={dialog.handleDiscardChanges}
      />
    </>
  );
}
