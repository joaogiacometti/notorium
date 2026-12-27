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
import type { ActionResult } from "@/lib/server/server-action-errors";

export type FlashcardDraft = Pick<FlashcardFormValues, "front" | "back"> &
  Partial<Pick<FlashcardFormValues, "type" | "speakFront" | "newFolderPath">>;

/**
 * Create-flashcard form values: empty, or a drafted card's faces and any
 * folder path it would create, optionally pre-selecting a folder.
 *
 * @example
 * getCreateFlashcardFormValues("folder-1");
 */
export function getCreateFlashcardFormValues(
  folderId?: string | null,
  draft?: FlashcardDraft,
): FlashcardFormValues {
  return {
    folderId: folderId ?? "",
    type: draft?.type ?? "basic",
    front: draft?.front ?? emptyDocument(),
    back: draft?.back ?? emptyDocument(),
    occlusion: null,
    speakFront: draft?.speakFront ?? false,
    ...(draft?.newFolderPath ? { newFolderPath: draft.newFolderPath } : {}),
  };
}

interface UseCreateFlashcardFormOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (flashcard: FlashcardEntity) => void;
  folderId?: string;
  draft?: FlashcardDraft;
  /** Saves the form instead of creating a card, as a triage merge does. */
  save?: (
    values: FlashcardFormValues,
  ) => Promise<ActionResult<{ flashcard?: FlashcardEntity }>>;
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
  draft,
  save,
}: Readonly<UseCreateFlashcardFormOptions>) {
  const values = getCreateFlashcardFormValues(folderId, draft);
  const form = useForm<FlashcardFormValues>({
    resolver: zodResolver(flashcardFormSchema),
    defaultValues: values,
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
    values,
    form,
    onSubmitAction: (values) => (save ?? createFlashcard)(values),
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
