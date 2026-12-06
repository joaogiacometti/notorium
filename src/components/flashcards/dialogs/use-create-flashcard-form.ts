"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { createFlashcard } from "@/app/actions/flashcards";
import { useFlashcardDialogState } from "@/components/flashcards/dialogs/use-flashcard-dialog-state";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import { getCreateFlashcardResetValues } from "@/features/flashcards/create-reset";
import type { FlashcardEntity } from "@/features/flashcards/types";
import {
  type FlashcardFormValues,
  flashcardFormSchema,
} from "@/features/flashcards/validation";
import { emptyDocument } from "@/lib/editor/document";

/**
 * Empty create-flashcard form values, optionally pre-selecting a folder.
 *
 * @example
 * getCreateFlashcardFormValues("folder-1");
 */
export function getCreateFlashcardFormValues(
  folderId?: string | null,
): FlashcardFormValues {
  return {
    folderId: folderId ?? "",
    front: emptyDocument(),
    back: emptyDocument(),
    speakFront: false,
  };
}

interface UseCreateFlashcardFormOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (flashcard: FlashcardEntity) => void;
  folderId?: string;
}

/**
 * Shared create-flashcard wiring: loads folders, owns the form, and drives submit
 * via {@link useFlashcardDialogState} with `closeOnSuccess: false` so the form
 * stays open for rapid consecutive captures.
 *
 * @example
 * const { folders, form, dialog } = useCreateFlashcardForm({ open, onOpenChange });
 */
export function useCreateFlashcardForm({
  open,
  onOpenChange,
  onCreated,
  folderId,
}: Readonly<UseCreateFlashcardFormOptions>) {
  const form = useForm<FlashcardFormValues>({
    resolver: zodResolver(flashcardFormSchema),
    defaultValues: getCreateFlashcardFormValues(folderId),
  });
  const { folders, foldersLoading, handleCreateFolder } =
    useCreateInlineFolderPicker({
      open,
      loadFoldersOnOpen: true,
      onFolderCreated: (createdFolderId) =>
        form.setValue("folderId", createdFolderId, {
          shouldDirty: true,
          shouldValidate: true,
        }),
    });

  const dialog = useFlashcardDialogState({
    mode: "create",
    open,
    onOpenChange,
    values: getCreateFlashcardFormValues(folderId),
    form,
    onSubmitAction: (values) => createFlashcard(values),
    onSuccess: (flashcard) => {
      if (flashcard) {
        onCreated?.(flashcard);
      }
    },
    getSuccessValues: (submittedValues, keepValues) =>
      getCreateFlashcardResetValues(submittedValues, keepValues),
    closeOnSuccess: false,
  });

  return { folders, foldersLoading, form, dialog, handleCreateFolder };
}
