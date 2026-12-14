"use client";

import {
  Controller,
  type FieldPath,
  type UseFormReturn,
  useWatch,
} from "react-hook-form";
import type { PendingFlashcardFolder } from "@/components/assistant/assistant-workspace-context";
import type { useActiveFlashcardEditor } from "@/components/assistant/use-active-flashcard-editor";
import { FolderSelect } from "@/components/shared/folder-select";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  type FlashcardFormValues,
  pendingNewFolderPath,
} from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";

interface FlashcardFolderFieldProps<TValues extends FlashcardFormValues> {
  form: UseFormReturn<TValues>;
  id: string;
  folders: FolderOption[];
  /** True while `folders` loads, so the chosen folder doesn't read as unset. */
  foldersLoading?: boolean;
  onCreateFolder?: (name: string) => Promise<boolean>;
  review: ReturnType<typeof useActiveFlashcardEditor>;
  /** Disables Accept/Discard while a save or upload runs. */
  reviewDisabled: boolean;
  disabled?: boolean;
}

/**
 * The card's folder picker, or the assistant's folder suggestion while one
 * waits for a decision. A picked folder wins over a pending new path.
 *
 * @example <FlashcardFolderField form={form} id="card-folder" folders={folders} review={review} reviewDisabled={false} />
 */
export function FlashcardFolderField<TValues extends FlashcardFormValues>({
  form,
  id,
  folders,
  foldersLoading,
  onCreateFolder,
  review,
  reviewDisabled,
  disabled,
}: Readonly<FlashcardFolderFieldProps<TValues>>) {
  const newFolderPath = useWatch({
    control: form.control,
    name: "newFolderPath" as FieldPath<TValues>,
  }) as string | undefined;
  const pending = review.pending?.fields.folder;

  if (pending) {
    return (
      <FolderSuggestion
        key={review.pending?.toolCallId}
        proposal={pending}
        disabled={reviewDisabled}
        onDecide={(accept) => review.decide?.("folder", accept)}
      />
    );
  }

  return (
    <Controller
      name={"folderId" as FieldPath<TValues>}
      control={form.control}
      render={({ field, fieldState }) => (
        <FolderSelect
          value={(field.value || null) as string | null}
          onChange={(value) => field.onChange(value ?? "")}
          folders={folders}
          loading={foldersLoading}
          id={id}
          error={fieldState.error?.message as string}
          ariaInvalid={fieldState.invalid}
          disabled={disabled || (folders.length === 0 && !onCreateFolder)}
          onCreateFolder={onCreateFolder}
          newFolderPath={pendingNewFolderPath({
            folderId: (field.value ?? "") as string,
            newFolderPath,
          })}
        />
      )}
    />
  );
}

/**
 * Load the folder list for an open card editor; a folder created from the
 * picker becomes the card's folder.
 * @example const { folders, handleCreateFolder } = useFlashcardFolderPicker(form);
 */
export function useFlashcardFolderPicker(
  form: UseFormReturn<FlashcardFormValues>,
) {
  return useCreateInlineFolderPicker({
    open: true,
    loadFoldersOnOpen: true,
    onFolderCreated: (folderId) =>
      form.setValue("folderId", folderId, {
        shouldDirty: true,
        shouldValidate: true,
      }),
  });
}

function FolderSuggestion({
  proposal,
  disabled,
  onDecide,
}: Readonly<{
  proposal: PendingFlashcardFolder;
  disabled: boolean;
  onDecide: (accept: boolean) => void;
}>) {
  return (
    <Field>
      <p className="text-sm leading-snug font-medium">Folder</p>
      <fieldset
        className="min-w-0 rounded-md border border-input"
        aria-label="folder suggestion"
      >
        <p className="min-w-0 px-3 py-2 text-sm">
          {proposal.original ? (
            <>
              <span className="text-muted-foreground line-through">
                {proposal.original}
              </span>{" "}
            </>
          ) : null}
          <span className="font-medium">{proposal.replacement}</span>
          {proposal.isNew ? (
            <span className="text-muted-foreground">
              {" "}
              · New folder, created when you save
            </span>
          ) : null}
        </p>
        <div className="flex items-center justify-end gap-2 border-t p-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onDecide(false)}
          >
            Discard folder
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => onDecide(true)}
          >
            Accept folder
          </Button>
        </div>
      </fieldset>
    </Field>
  );
}
