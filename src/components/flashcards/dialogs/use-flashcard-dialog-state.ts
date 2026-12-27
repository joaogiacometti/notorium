"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { type UseFormReturn, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import type { FlashcardType } from "@/features/flashcards/card-type";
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
import { documentHasContent, emptyDocument } from "@/lib/editor/document";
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

/** Whether two form states hold what tells a card apart from the others. */
function asksTheSame(a: FlashcardFormValues, b: FlashcardFormValues): boolean {
  return (
    a.occlusion?.image.src === b.occlusion?.image.src &&
    documentsEqual(a.front, b.front)
  );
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
  const [discardFor, setDiscardFor] = useState<"close" | FlashcardType | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeRequested = useRef(false);
  const [rejected, setRejected] = useState<TValues | null>(null);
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
      setRejected(null);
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
    if (!open || !rejected || !asksTheSame(rejected, currentValues)) {
      setRejected(null);
    }
  }, [currentValues, open, rejected]);

  function hasUnsavedChanges() {
    const hasContent =
      documentHasContent(currentValues.front) ||
      documentHasContent(currentValues.back) ||
      currentValues.occlusion !== null;
    // A create dialog may start from a draft: only edits to it are unsaved.
    return (
      hasPendingEdits ||
      (!flashcardFormValuesEqual(currentValues, savedValuesRef.current) &&
        (mode === "edit" || hasContent))
    );
  }

  function closeWithoutSaving() {
    form.reset(savedValuesRef.current);
    setDiscardFor(null);
    onOpenChange(false);
  }

  /** Types share no content, so another one starts empty in the same folder. */
  function switchType(type: FlashcardType) {
    form.reset({
      ...currentValues,
      type,
      front: emptyDocument(),
      back: emptyDocument(),
      occlusion: null,
    });
    setEditorResetVersion((currentVersion) => currentVersion + 1);
    setDiscardFor(null);
  }

  function handleTypeChange(type: FlashcardType) {
    if (type === currentValues.type) return;
    if (hasUnsavedChanges()) setDiscardFor(type);
    else switchType(type);
  }

  function handleDiscardChanges() {
    if (discardFor === null) return;
    if (discardFor === "close") closeWithoutSaving();
    else switchType(discardFor);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isSubmitting) {
      // Keep the draft mounted for error feedback if the save fails.
      closeRequested.current = true;
      return;
    }

    if (nextOpen) {
      setDiscardFor(null);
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

    if (hasUnsavedChanges()) setDiscardFor("close");
    else closeWithoutSaving();
  }

  async function handleSubmit(data: TValues) {
    if (isSubmitting || hasPendingEdits) {
      return;
    }

    setIsSubmitting(true);
    setIsSaved(false);
    setRejected(null);

    try {
      const result = await onSubmitAction(data);
      if (!result.success) {
        if (result.errorCode === "flashcards.duplicateFront") {
          setRejected(currentValues);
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
      setDiscardFor(null);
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
    discardDialogOpen: discardFor !== null,
    handleKeepEditing: () => setDiscardFor(null),
    isSubmitting,
    isSaved,
    editorResetVersion,
    keepFrontAfterSubmit,
    setKeepFrontAfterSubmit,
    keepBackAfterSubmit,
    setKeepBackAfterSubmit,
    isDuplicateFront:
      open && rejected !== null && asksTheSame(rejected, currentValues),
    duplicateFrontMessage: getActionErrorMessage("flashcards.duplicateFront"),
    handleDiscardChanges,
    handleOpenChange,
    handleTypeChange,
    handleSubmit,
  };
}
