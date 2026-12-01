"use client";

import { CreateFlashcardForm } from "@/components/flashcards/dialogs/create-flashcard-form";
import { FlashcardEditorDialogContent } from "@/components/flashcards/dialogs/flashcard-editor-dialog-content";
import { useCreateFlashcardForm } from "@/components/flashcards/dialogs/use-create-flashcard-form";
import { UnsavedChangesDialog } from "@/components/shared/unsaved-changes-dialog";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import type { FlashcardEntity } from "@/features/flashcards/types";

interface CreateFlashcardDialogProps {
  folderId?: string;
  trigger?: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (flashcard: FlashcardEntity) => void;
}

export function CreateFlashcardDialog({
  folderId,
  trigger,
  open,
  onOpenChange,
  onCreated,
}: Readonly<CreateFlashcardDialogProps>) {
  const { folders, foldersLoading, form, dialog, handleCreateFolder } =
    useCreateFlashcardForm({
      open,
      onOpenChange,
      onCreated,
      folderId,
    });

  return (
    <>
      <Dialog open={open} onOpenChange={dialog.handleOpenChange}>
        {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
        <FlashcardEditorDialogContent title="Create flashcard">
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
            keepOptions={{
              keepFrontAfterSubmit: dialog.keepFrontAfterSubmit,
              onKeepFrontAfterSubmitChange: dialog.setKeepFrontAfterSubmit,
              keepBackAfterSubmit: dialog.keepBackAfterSubmit,
              onKeepBackAfterSubmitChange: dialog.setKeepBackAfterSubmit,
            }}
          />
        </FlashcardEditorDialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={dialog.discardDialogOpen}
        onOpenChange={dialog.setDiscardDialogOpen}
        onDiscard={dialog.handleDiscardChanges}
      />
    </>
  );
}
