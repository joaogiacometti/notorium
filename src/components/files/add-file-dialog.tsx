"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UploadSimpleIcon } from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import {
  type ChangeEvent,
  type DragEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { DocumentIcon } from "@/components/documents/document-kind-icons";
import {
  getDroppedFiles,
  hasDraggedFiles,
} from "@/components/files/file-drag-events";
import { FolderSelect } from "@/components/shared/folder-select";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  detectFileFormat,
  fileTitleFromFileName,
  getFileProblem,
  SUPPORTED_FILE_ACCEPT,
} from "@/features/files/utils";
import {
  type AddFileFormValues,
  addFileFormSchema,
} from "@/features/files/validation";
import type { FolderOption } from "@/features/folders/types";
import { uploadFileDocument } from "@/lib/attachments/upload-file-document";
import { invalidateDocumentViews } from "@/lib/client-cache/invalidation";
import { LIMITS } from "@/lib/config/limits";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { cn } from "@/lib/utils";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    return `${kilobytes.toFixed(kilobytes >= 100 ? 0 : 1)} KB`;
  }
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

interface AddFileDialogProps {
  folderId?: string;
  /** When set, the dialog shows a folder picker preselected to `folderId`. */
  folders?: FolderOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (fileId: string, folderId: string) => void;
}

/**
 * Picks a file, uploads it straight to media storage with progress, and adds it
 * to the folder as a document.
 *
 * @example
 * <AddFileDialog folderId={id} open onOpenChange={setOpen} onSuccess={openFile} />
 */
export function AddFileDialog({
  folderId,
  folders: initialFolders,
  open,
  onOpenChange,
  onSuccess,
}: Readonly<AddFileDialogProps>) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  // The title this dialog filled in, which a newly picked file replaces.
  const [autoTitle, setAutoTitle] = useState<string | null>(null);
  const isUploading = progress !== null;
  const emptyValues = { folderId: folderId ?? "", title: "" };
  const form = useForm<AddFileFormValues>({
    resolver: zodResolver(addFileFormSchema),
    defaultValues: emptyValues,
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

  // The search palette keeps this dialog mounted, so pick up the current
  // folder each time it opens.
  useEffect(() => {
    if (open) {
      form.reset({ folderId: folderId ?? "", title: "" });
    }
  }, [form, open, folderId]);
  const fileProblem = file
    ? getFileProblem(file)
    : form.formState.isSubmitted
      ? "Choose a PDF or EPUB file."
      : null;

  function selectFile(picked: File | null) {
    setFile(picked);
    const title = form.getValues("title");
    if (!picked || (title && title !== autoTitle)) return;
    const fromName = fileTitleFromFileName(picked.name);
    form.setValue("title", fromName);
    setAutoTitle(fromName);
    if (detectFileFormat(picked)?.type === "epub") {
      void prefillBookTitle(picked, fromName);
    }
  }

  // A book names itself better than its file does; the typed title wins.
  async function prefillBookTitle(book: File, fromName: string) {
    const { readEpubTitle } = await import("@/components/epubs/epub-archive");
    const title = (await readEpubTitle(book))?.slice(0, LIMITS.fileTitleMax);
    if (title && form.getValues("title") === fromName) {
      form.setValue("title", title, { shouldValidate: true });
      setAutoTitle(title);
    }
  }

  async function handleSubmit(values: AddFileFormValues) {
    if (isUploading || !file || fileProblem) return;

    setProgress(0);
    try {
      const result = await uploadFileDocument({
        folderId: values.folderId,
        title: values.title,
        file,
        onProgress: setProgress,
      });
      if (!result.success) {
        toast.error(resolveActionErrorMessage(result));
        return;
      }
      await invalidateDocumentViews(queryClient, [result.folderId]);
      onOpenChange(false);
      onSuccess(result.fileId, result.folderId);
    } finally {
      setProgress(null);
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isUploading) return;
    if (!nextOpen) {
      form.reset(emptyValues);
      setFile(null);
      setAutoTitle(null);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add file</DialogTitle>
          <DialogDescription className="sr-only">
            Upload a file to read in this folder.
          </DialogDescription>
        </DialogHeader>
        <form id="form-add-file" onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup className="gap-4">
            {initialFolders ? (
              <Controller
                name="folderId"
                control={form.control}
                render={({ field, fieldState }) => (
                  <FolderSelect
                    loading={foldersLoading}
                    value={field.value}
                    onChange={(value) => field.onChange(value ?? "")}
                    folders={folders}
                    id="form-add-file-folder"
                    error={fieldState.error?.message}
                    ariaInvalid={fieldState.invalid}
                    disabled={isUploading}
                    onCreateFolder={handleCreateFolder}
                  />
                )}
              />
            ) : null}
            <Field data-invalid={fileProblem !== null}>
              <FieldLabel htmlFor="form-add-file-file">File</FieldLabel>
              <FileDropZone
                file={file}
                disabled={isUploading}
                invalid={fileProblem !== null}
                describedById="form-add-file-file-help"
                onSelectFile={selectFile}
              />
              {fileProblem ? (
                <FieldError
                  id="form-add-file-file-help"
                  errors={[{ message: fileProblem }]}
                />
              ) : (
                <FieldDescription id="form-add-file-file-help">
                  PDF or EPUB, up to {LIMITS.fileMaxMegabytes} MB.
                </FieldDescription>
              )}
            </Field>
            <Controller
              name="title"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="form-add-file-title">Title</FieldLabel>
                  <Input
                    {...field}
                    id="form-add-file-title"
                    aria-invalid={fieldState.invalid}
                    disabled={isUploading}
                  />
                  {fieldState.invalid ? (
                    <FieldError errors={[fieldState.error]} />
                  ) : null}
                </Field>
              )}
            />
            {isUploading ? <UploadProgressBar percentage={progress} /> : null}
            <FormDialogFooter pending={isUploading} idleLabel="Upload file" />
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface FileDropZoneProps {
  file: File | null;
  disabled: boolean;
  invalid: boolean;
  describedById: string;
  onSelectFile: (file: File | null) => void;
}

function FileDropZone({
  file,
  disabled,
  invalid,
  describedById,
  onSelectFile,
}: Readonly<FileDropZoneProps>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onSelectFile(event.target.files?.[0] ?? null);
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    setIsDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLButtonElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragActive(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragActive(false);
    if (disabled) {
      return;
    }
    const dropped = getDroppedFiles(event.dataTransfer)[0] ?? null;
    if (!dropped) {
      return;
    }
    // Clear the native input so re-picking a previously browsed file fires `change`.
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onSelectFile(dropped);
  }

  return (
    <>
      <input
        ref={inputRef}
        id="form-add-file-file"
        type="file"
        accept={SUPPORTED_FILE_ACCEPT}
        aria-invalid={invalid}
        disabled={disabled}
        tabIndex={-1}
        onChange={handleChange}
        className="sr-only"
      />
      <button
        type="button"
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedById}
        onClick={() => inputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-5 text-center text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
          isDragActive
            ? "border-primary bg-primary/10"
            : invalid
              ? "border-destructive bg-destructive/5"
              : "border-muted-foreground/70 bg-muted/20 hover:border-primary hover:bg-muted/50",
        )}
      >
        {isDragActive ? (
          <>
            <UploadSimpleIcon className="size-4.5 text-primary" aria-hidden />
            <span className="font-medium">Drop file to select</span>
          </>
        ) : file ? (
          <>
            <DocumentIcon
              document={{ kind: "file", type: detectFileFormat(file)?.type }}
              className="size-4.5 text-muted-foreground"
            />
            <span className="max-w-full truncate font-medium text-foreground">
              {file.name}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatFileSize(file.size)} · Click or drop to replace
            </span>
          </>
        ) : (
          <>
            <UploadSimpleIcon
              className="size-4.5 text-muted-foreground"
              aria-hidden
            />
            <span className="font-medium text-foreground">
              Drop a PDF or EPUB here, or browse
            </span>
          </>
        )}
      </button>
    </>
  );
}

function UploadProgressBar({ percentage }: Readonly<{ percentage: number }>) {
  const rounded = Math.round(percentage);
  return (
    <div
      role="progressbar"
      aria-label="Upload progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={rounded}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className="h-full bg-primary transition-[width]"
        style={{ width: `${rounded}%` }}
      />
    </div>
  );
}
