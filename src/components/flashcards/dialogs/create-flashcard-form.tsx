"use client";

import { useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useActiveFlashcardEditor } from "@/components/assistant/use-active-flashcard-editor";
import { SimilarFlashcardsNotice } from "@/components/flashcards/dialogs/similar-flashcards-notice";
import { FlashcardCardEditor } from "@/components/flashcards/shared/flashcard-card-editor";
import { FlashcardFolderField } from "@/components/flashcards/shared/flashcard-folder-field";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";
import { cn } from "@/lib/utils";

interface CreateFlashcardKeepOptions {
  keepFrontAfterSubmit: boolean;
  onKeepFrontAfterSubmitChange: (value: boolean) => void;
  keepBackAfterSubmit: boolean;
  onKeepBackAfterSubmitChange: (value: boolean) => void;
}

interface CreateFlashcardFormProps<TValues extends FlashcardFormValues> {
  open: boolean;
  form: UseFormReturn<TValues>;
  formId: string;
  editorResetVersion?: number;
  folders: FolderOption[];
  foldersLoading?: boolean;
  onCreateFolder?: (name: string) => Promise<boolean>;
  onSubmit: (values: TValues) => Promise<void>;
  isSubmitting: boolean;
  isSaved?: boolean;
  duplicateFrontMessage: string | null;
  /** "Keep front/back" serve a run of captures; a reviewed draft has none. */
  keepOptions?: CreateFlashcardKeepOptions;
  /** Submit button labels, when saving does more than create the card. */
  submitLabels?: SubmitLabels;
  /** Cards this save replaces (merged or rewritten): not listed as similar. */
  replaces?: readonly string[];
}

export interface SubmitLabels {
  idle: string;
  saved: string;
}

const createLabels: SubmitLabels = {
  idle: "Create",
  saved: "Created",
};

/**
 * Body and footer of the create dialog: folder, the shared card editor, and
 * a footer that keeps chosen fields for rapid consecutive captures.
 *
 * @example <CreateFlashcardForm open form={form} formId="form-create-flashcard" ... />
 */
export function CreateFlashcardForm<TValues extends FlashcardFormValues>({
  open,
  form,
  formId,
  editorResetVersion,
  folders,
  foldersLoading,
  onCreateFolder,
  onSubmit,
  isSubmitting,
  isSaved,
  duplicateFrontMessage,
  keepOptions,
  submitLabels = createLabels,
  replaces,
}: Readonly<CreateFlashcardFormProps<TValues>>) {
  const [pendingImageUploads, setPendingImageUploads] = useState(0);
  const isImageUploading = pendingImageUploads > 0;
  const review = useActiveFlashcardEditor({
    form,
    enabled: open,
    resetVersion: editorResetVersion,
    folders,
    foldersLoading,
    blocked: isSubmitting || isImageUploading,
  });
  const submitBlocked = isSubmitting || isImageUploading || review.blocked;

  function handleImageUploadPendingChange(pending: boolean) {
    setPendingImageUploads((current) =>
      pending ? current + 1 : Math.max(0, current - 1),
    );
  }

  const submit = form.handleSubmit(async (values) => {
    if (!submitBlocked) await onSubmit(values);
  });

  return (
    <form id={formId} onSubmit={submit} className="flex min-h-0 flex-col">
      <div
        inert={isSubmitting}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6"
      >
        <FlashcardFolderField
          disabled={isSubmitting}
          form={form}
          id={`${formId}-folder`}
          folders={folders}
          foldersLoading={foldersLoading}
          onCreateFolder={onCreateFolder}
          review={review}
          reviewDisabled={isSubmitting || isImageUploading}
        />
        <FlashcardCardEditor
          form={form}
          idPrefix={formId}
          review={review}
          reviewDisabled={isSubmitting || isImageUploading}
          frontError={duplicateFrontMessage}
          editorKey={editorResetVersion}
          onCtrlEnter={() => void submit()}
          onImageUploadPendingChange={(_side, pending) =>
            handleImageUploadPendingChange(pending)
          }
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-t px-4 py-3 sm:px-6">
        {keepOptions ? (
          <>
            <KeepFieldToggle
              id={`${formId}-keep-front`}
              label="Keep front"
              checked={keepOptions.keepFrontAfterSubmit}
              disabled={isSubmitting}
              onCheckedChange={keepOptions.onKeepFrontAfterSubmitChange}
            />
            <KeepFieldToggle
              id={`${formId}-keep-back`}
              label="Keep back"
              checked={keepOptions.keepBackAfterSubmit}
              disabled={isSubmitting}
              onCheckedChange={keepOptions.onKeepBackAfterSubmitChange}
            />
          </>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {/* Saving refreshes card reads, and the check would find the card being saved. */}
          {isSubmitting ? null : (
            <SimilarFlashcardsNotice form={form} exclude={replaces} />
          )}
          <Button
            type="submit"
            form={formId}
            disabled={submitBlocked}
            aria-busy={isSubmitting || undefined}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            className={cn(
              isSaved &&
                "bg-(--intent-success-fill) text-primary-foreground hover:bg-(--intent-success-fill)/90",
            )}
          >
            <AsyncButtonContent
              pending={isSubmitting}
              idleLabel={submitLabels.idle}
              saved={isSaved}
              savedLabel={submitLabels.saved}
            />
          </Button>
        </div>
      </div>
    </form>
  );
}

interface KeepFieldToggleProps {
  id: string;
  label: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}

function KeepFieldToggle({
  id,
  label,
  checked,
  disabled,
  onCheckedChange,
}: Readonly<KeepFieldToggleProps>) {
  return (
    <div
      className="flex items-center gap-2"
      title={`${label} for the next card`}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {label}
      </label>
    </div>
  );
}
