"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { FolderSelect } from "@/components/shared/folder-select";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FolderOption } from "@/features/folders/types";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import {
  type ActionResult,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";

interface CreateDocumentForm {
  folderId: string;
  title: string;
}

/** What opening a create dialog needs, whatever the document kind. */
export interface CreateDocumentDialogProps {
  folderId?: string;
  folders?: FolderOption[];
  trigger?: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (documentId: string, folderId: string) => void;
}

interface CreateTitledDocumentDialogProps extends CreateDocumentDialogProps {
  /** Singular name shown mid-sentence, such as "note". */
  kindLabel: string;
  /** Prefix of the form's element ids, such as "form-create-note". */
  formId: string;
  titlePlaceholder: string;
  schema: z.ZodType<CreateDocumentForm, CreateDocumentForm>;
  create: (
    data: CreateDocumentForm,
  ) => Promise<ActionResult<{ id: string; folderId: string }>>;
}

/**
 * Creates a document that starts empty with only a title: in the given folder,
 * or in one the user picks when `folders` is passed.
 *
 * @example
 * <CreateTitledDocumentDialog kindLabel="note" formId="form-create-note" {...props} />
 */
export function CreateTitledDocumentDialog({
  kindLabel,
  formId,
  titlePlaceholder,
  schema,
  create,
  folderId,
  folders: initialFolders,
  trigger,
  open,
  onOpenChange,
  onSuccess,
}: Readonly<CreateTitledDocumentDialogProps>) {
  const queryClient = useQueryClient();
  const form = useForm<CreateDocumentForm>({
    resolver: zodResolver(schema),
    defaultValues: { folderId: folderId ?? "", title: "" },
  });
  const { folders, foldersLoading, handleCreateFolder } =
    useCreateInlineFolderPicker({
      initialFolders,
      open,
      onFolderCreated: (createdFolderId) =>
        form.setValue("folderId", createdFolderId, {
          shouldDirty: true,
          shouldValidate: true,
        }),
    });

  useEffect(() => {
    if (open) {
      form.reset({ folderId: folderId ?? "", title: "" });
    }
  }, [form, open, folderId]);

  const { isSubmitting } = form.formState;

  async function handleSubmit(data: CreateDocumentForm) {
    const result = await create(data);

    if (!result.success) {
      toast.error(resolveActionErrorMessage(result));
      return;
    }

    await invalidateDocumentViews(queryClient, [result.folderId]);
    onOpenChange(false);
    onSuccess(result.id, result.folderId);
  }

  return (
    <Dialog open={open} onOpenChange={isSubmitting ? undefined : onOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent
        className="sm:max-w-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          form.setFocus("title");
        }}
      >
        <DialogHeader>
          <DialogTitle>Create {kindLabel}</DialogTitle>
          <DialogDescription className="sr-only">
            Create a {kindLabel} with a title.
          </DialogDescription>
        </DialogHeader>
        <form id={`${formId}-title`} onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup className="gap-4">
            {initialFolders ? (
              <Controller
                name="folderId"
                control={form.control}
                render={({ field, fieldState }) => (
                  <FolderSelect
                    disabled={isSubmitting}
                    loading={foldersLoading}
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? "")}
                    folders={folders}
                    id={`${formId}-folder`}
                    error={fieldState.error?.message}
                    ariaInvalid={fieldState.invalid}
                    onCreateFolder={handleCreateFolder}
                  />
                )}
              />
            ) : null}
            <Controller
              name="title"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`${formId}-title-input`}>
                    Title
                  </FieldLabel>
                  <Input
                    readOnly={isSubmitting}
                    {...field}
                    id={`${formId}-title-input`}
                    placeholder={titlePlaceholder}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : null}
                </Field>
              )}
            />
            <FormDialogFooter
              pending={isSubmitting}
              idleLabel={`Create ${kindLabel}`}
            />
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
