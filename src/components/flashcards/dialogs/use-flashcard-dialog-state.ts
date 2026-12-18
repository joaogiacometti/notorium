"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type UseFormReturn, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import {
  flashcardFormValuesEqual,
  shouldSyncFlashcardDialogValues,
} from "@/features/flashcards/dialog-sync";
import type { FlashcardEntity } from "@/features/flashcards/types";
import {
  adoptSavedFolder,
  type FlashcardFormValues,
  pendingNewFolderPath,
} from "@/features/flashcards/validation";
import {
  invalidateFlashcardViews,
  invalidateFolderViews,
} from "@/lib/client-cache/invalidation";
import {
  documentHasContent,
  type RichTextDocument,
} from "@/lib/editor/document";
import { documentsEqual } from "@/lib/editor/document-schema";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";
import {
  type ActionResult,
  getActionErrorMessage,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";

interface UseFlashcardDialogStateOptions<TValues extends FlashcardFormValues> {
  mode: "create" | "edit";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  values: TValues;
  form: UseFormReturn<TValues>;
  onSubmitAction: (
    values: TValues,
  ) => Promise<ActionResult<{ flashcard?: FlashcardEntity }>>;
  onSuccess?: (flashcard?: FlashcardEntity) => void | Promise<void>;
  getSuccessValues: (
    values: TValues,
    options: {
      keepFrontAfterSubmit: boolean;
      keepBackAfterSubmit: boolean;
    },
  ) => TValues;
  closeOnSuccess: boolean;
}

/**
 * Preserve dialog drafts and show duplicate-front feedback only after a save.
 * @example const dialog = useFlashcardDialogState({ ...options, form });
 */
export function useFlashcardDialogState<TValues extends FlashcardFormValues>({
  mode,
  open,
  onOpenChange,
  values,
  form,
  onSubmitAction,
  onSuccess,
  getSuccessValues,
  closeOnSuccess,
}: Readonly<UseFlashcardDialogStateOptions<TValues>>) {
  const queryClient = useQueryClient();
  const workspace = useAssistantWorkspace();
  const hasPendingEdits = Boolean(workspace?.pending);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeRequested = useRef(false);
  const [rejectedFront, setRejectedFront] = useState<RichTextDocument | null>(
    null,
  );
  const [keepFrontAfterSubmit, setKeepFrontAfterSubmit] = useState(false);
  const [keepBackAfterSubmit, setKeepBackAfterSubmit] = useState(false);
  const [editorResetVersion, setEditorResetVersion] = useState(0);
  const [isSaved, setIsSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousOpenRef = useRef(false);
  const previousValuesRef = useRef<TValues | null>(null);
  const savedValuesRef = useRef(values);
  const currentValues = useWatch({ control: form.control }) as TValues;

  useEffect(() => {
    if (!open && mode === "create") {
      setKeepFrontAfterSubmit(false);
      setKeepBackAfterSubmit(false);
    }
  }, [mode, open]);

  useEffect(() => {
    if (
      shouldSyncFlashcardDialogValues({
        open,
        wasOpen: previousOpenRef.current,
        previousValues: previousValuesRef.current,
        nextValues: values,
      })
    ) {
      form.reset(values);
      savedValuesRef.current = values;
      setRejectedFront(null);
    }

    previousOpenRef.current = open;
    previousValuesRef.current = values;
  }, [form, open, values]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  useBeforeUnload(
    open && (form.formState.isDirty || hasPendingEdits || isSubmitting),
  );

  useEffect(() => {
    if (
      !open ||
      !rejectedFront ||
      !documentsEqual(rejectedFront, currentValues.front)
    ) {
      setRejectedFront(null);
    }
  }, [currentValues.front, open, rejectedFront]);

  function handleDiscardChanges() {
    if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    form.reset(savedValuesRef.current);
    setDiscardDialogOpen(false);
    setIsSaved(false);
    onOpenChange(false);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmitting) {
      // Keep the draft mounted for error feedback if the save fails.
      closeRequested.current = true;
      return;
    }

    if (nextOpen) {
      setDiscardDialogOpen(false);
      if (mode === "create") {
        setKeepFrontAfterSubmit(false);
        setKeepBackAfterSubmit(false);
      }
      onOpenChange(true);
      return;
    }

    if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setIsSaved(false);

    const hasFrontContent = documentHasContent(currentValues.front);
    const hasBackContent = documentHasContent(currentValues.back);
    const hasContent = hasFrontContent || hasBackContent;
    const savedValues = savedValuesRef.current;
    // A create dialog may start from a draft: only edits to it are unsaved.
    const hasUnsavedChanges =
      !flashcardFormValuesEqual(currentValues, savedValues) &&
      (mode === "edit" || hasContent);

    if (hasUnsavedChanges || hasPendingEdits) {
      setDiscardDialogOpen(true);
      return;
    }

    form.reset(savedValuesRef.current);
    setDiscardDialogOpen(false);
    onOpenChange(false);
  }

  async function handleSubmit(data: TValues) {
    if (isSubmitting || hasPendingEdits) {
      return;
    }

    setIsSubmitting(true);
    setIsSaved(false);
    setRejectedFront(null);

    try {
      const result = await onSubmitAction(data);
      if (!result.success) {
        if (result.errorCode === "flashcards.duplicateFront") {
          setRejectedFront(data.front);
          return;
        }

        toast.error(resolveActionErrorMessage(result));
        return;
      }

      await invalidateFlashcardViews(queryClient);
      const keptValues = getSuccessValues(data, {
        keepFrontAfterSubmit,
        keepBackAfterSubmit,
      });
      const successValues = result.flashcard
        ? adoptSavedFolder(keptValues, result.flashcard)
        : keptValues;
      if (pendingNewFolderPath(data)) await invalidateFolderViews(queryClient);

      form.reset(successValues);
      savedValuesRef.current = successValues;
      setEditorResetVersion((currentVersion) => currentVersion + 1);
      setDiscardDialogOpen(false);
      await onSuccess?.(result.flashcard);

      if (closeOnSuccess || closeRequested.current) {
        onOpenChange(false);
      } else {
        setIsSaved(true);
        if (savedTimerRef.current) {
          clearTimeout(savedTimerRef.current);
        }
        savedTimerRef.current = setTimeout(() => {
          setIsSaved(false);
        }, 1200);
      }
    } finally {
      closeRequested.current = false;
      setIsSubmitting(false);
    }
  }

  return {
    discardDialogOpen,
    setDiscardDialogOpen,
    isSubmitting,
    isSaved,
    editorResetVersion,
    keepFrontAfterSubmit,
    setKeepFrontAfterSubmit,
    keepBackAfterSubmit,
    setKeepBackAfterSubmit,
    isDuplicateFront:
      open &&
      Boolean(
        rejectedFront && documentsEqual(rejectedFront, currentValues.front),
      ),
    duplicateFrontMessage: getActionErrorMessage("flashcards.duplicateFront"),
    handleDiscardChanges,
    handleOpenChange,
    handleSubmit,
  };
}
