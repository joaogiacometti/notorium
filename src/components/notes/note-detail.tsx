"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardTextIcon, CopyIcon } from "@phosphor-icons/react/ssr";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { editNote } from "@/app/actions/notes";
import { AssistantSurfaceHost } from "@/components/assistant/assistant-surface-host";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { buildDocumentContext } from "@/components/assistant/study-context-content";
import { useActiveNoteEditor } from "@/components/assistant/use-active-note-editor";
import { useLazyStudyContext } from "@/components/assistant/use-study-context";
import { DocumentAutosaveFeedback } from "@/components/documents/document-autosave-feedback";
import { DocumentDetailActions } from "@/components/documents/document-detail-actions";
import { DocumentTitleReview } from "@/components/documents/document-title-review";
import { ZenModeToggle } from "@/components/documents/zen-mode-toggle";
import { ZenTopBar } from "@/components/documents/zen-top-bar";
import { NoteDocumentReview } from "@/components/notes/note-document-review";
import {
  NoteLinkedFrom,
  useNoteConnections,
} from "@/components/notes/note-linked-from";
import { AppPageContainer } from "@/components/shared/app-page-container";
import { LazyTiptapEditor as TiptapEditor } from "@/components/shared/lazy-tiptap-editor";
import { PageTopBar } from "@/components/shared/page-top-bar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field";
import type { NoteEntity } from "@/features/notes/types";
import { type EditNoteForm, editNoteSchema } from "@/features/notes/validation";
import { syncSavedNoteViews } from "@/lib/client-cache/invalidation";
import {
  copyNoteContentToClipboard,
  type NoteCopyFormat,
} from "@/lib/clipboard/note-content";
import { emptyDocument, type RichTextDocument } from "@/lib/editor/document";
import { documentsEqual } from "@/lib/editor/document-schema";
import { extractNoteLinkIds } from "@/lib/editor/note-links";
import { useDocumentAutosave } from "@/lib/editor/use-document-autosave";
import { useZenMode } from "@/lib/editor/use-zen-mode";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import { cn } from "@/lib/utils";

interface NoteDetailProps {
  note: NoteEntity;
  folderName: string;
}

function getEditValues(note: NoteEntity): EditNoteForm {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
  };
}

function isSameNoteEdit(left: EditNoteForm, right: EditNoteForm) {
  return (
    left.title === right.title &&
    documentsEqual(
      left.content ?? emptyDocument(),
      right.content ?? emptyDocument(),
    )
  );
}

function sameNoteLinkIds(
  left: RichTextDocument,
  right: RichTextDocument,
): boolean {
  const leftIds = extractNoteLinkIds(left);
  const rightIds = extractNoteLinkIds(right);
  if (leftIds.length !== rightIds.length) return false;
  const rightSet = new Set(rightIds);
  return leftIds.every((id) => rightSet.has(id));
}

export function NoteDetail({ note, folderName }: Readonly<NoteDetailProps>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [, startNavTransition] = useTransition();
  const { isZenMode, toggleZenMode } = useZenMode();
  const assistantWorkspace = useAssistantWorkspace();
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [assistantEditor, setAssistantEditor] = useState<Editor | null>(null);
  const [savedRevision, setSavedRevision] = useState(0);
  const lastSavedValuesRef = useRef(getEditValues(note));
  const hasValidationErrorRef = useRef(false);
  const form = useForm<EditNoteForm>({
    resolver: zodResolver(editNoteSchema),
    defaultValues: getEditValues(note),
  });
  const watchedTitle = form.watch("title");
  const watchedContent = form.watch("content") ?? emptyDocument();
  const documentReview = useActiveNoteEditor({
    editor: assistantEditor,
    form,
    id: note.id,
    title: watchedTitle,
    folderPath: folderName,
    blocked: isImageUploading,
  });
  useLazyStudyContext(() => {
    const values = form.getValues();
    return buildDocumentContext(
      "note",
      values.title,
      folderName,
      values.content ?? emptyDocument(),
    );
  }, `${note.id}\0${watchedTitle}\0${folderName}\0${savedRevision}`);
  useEffect(() => {
    const nextValues = getEditValues(note);
    const currentValues = form.getValues();
    const previousSavedValues = lastSavedValuesRef.current;
    const isDifferentNote = currentValues.id !== note.id;
    const hasLocalEdits = !isSameNoteEdit(currentValues, previousSavedValues);

    lastSavedValuesRef.current = nextValues;

    if (
      isDifferentNote ||
      !hasLocalEdits ||
      isSameNoteEdit(currentValues, nextValues)
    ) {
      form.reset(nextValues);
    }
  }, [form, note]);

  const connections = useNoteConnections(note.id);
  const autosave = useDocumentAutosave({
    documentId: note.id,
    initialValue: getEditValues(note),
    value: { id: note.id, title: watchedTitle, content: watchedContent },
    blocked: isImageUploading,
    persist: async (values) => {
      if (!editNoteSchema.safeParse(values).success) {
        hasValidationErrorRef.current = true;
        await form.trigger();
        return "invalid";
      }
      if (hasValidationErrorRef.current) {
        hasValidationErrorRef.current = false;
        form.clearErrors();
      }
      const result = await editNote(values);
      if (!result.success) {
        toast.error(resolveActionErrorMessage(result));
        return "failed";
      }
      const previousSaved = lastSavedValuesRef.current;
      const titleChanged = previousSaved.title !== values.title;
      const linksChanged = !sameNoteLinkIds(
        previousSaved.content ?? emptyDocument(),
        values.content ?? emptyDocument(),
      );
      if (form.getValues("id") === values.id)
        lastSavedValuesRef.current = values;
      setSavedRevision((revision) => revision + 1);
      await syncSavedNoteViews(queryClient, {
        folderId: note.folderId,
        noteId: note.id,
        title: values.title,
        titleChanged,
        linksChanged,
      });
      return "saved";
    },
    onError: () => toast.error("Couldn't save the note"),
  });

  async function copyNoteContent(format: NoteCopyFormat) {
    try {
      await copyNoteContentToClipboard(
        form.getValues("content") ?? emptyDocument(),
        format,
      );
      toast.success("Note copied.");
    } catch {
      toast.error("Could not copy note.");
    }
  }

  const noteActions = (
    <>
      <DocumentAutosaveFeedback {...autosave} />
      <ZenModeToggle
        isZenMode={isZenMode}
        onToggle={toggleZenMode}
        className="size-9"
      />
      <DocumentDetailActions
        kind="note"
        document={{ id: note.id, folderId: note.folderId, title: watchedTitle }}
        // Autosave carries the title too, so a rename goes through the draft
        // rather than race it.
        onRename={(title) =>
          form.setValue("title", title, {
            shouldDirty: true,
            shouldValidate: true,
          })
        }
      >
        <DropdownMenuItem onClick={() => void copyNoteContent("rich")}>
          <CopyIcon aria-hidden />
          Copy as rich text
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copyNoteContent("plain")}>
          <ClipboardTextIcon aria-hidden />
          Copy as plain text
        </DropdownMenuItem>
      </DocumentDetailActions>
    </>
  );

  return (
    <>
      {!isZenMode ? (
        <PageTopBar
          breadcrumb={{
            parent: folderName
              ? { label: folderName, icon: "folder" }
              : undefined,
            current: { label: watchedTitle },
          }}
          actions={noteActions}
        />
      ) : null}
      <AppPageContainer
        maxWidth="5xl"
        className={cn(
          "lg:flex lg:flex-col lg:overflow-hidden",
          isZenMode && assistantWorkspace?.open && "lg:pr-96",
          isZenMode
            ? "fixed inset-0 z-immersive flex h-svh max-w-none flex-col overflow-hidden bg-background pt-0 pb-4"
            : "pt-4 lg:h-[calc(100svh-3.5rem)] lg:pb-6",
        )}
      >
        {isZenMode ? (
          <>
            <AssistantSurfaceHost />
            <ZenTopBar
              title={watchedTitle}
              actions={noteActions}
              // The page's own padding already sets it in.
              className="px-0 sm:px-0 lg:px-0"
            />
          </>
        ) : null}
        <div
          className={cn(
            "flex flex-col gap-6 lg:min-h-0 lg:flex-1",
            isZenMode ? "min-h-0 flex-1" : null,
          )}
        >
          <form
            className={cn(
              "min-w-0 space-y-4",
              isZenMode
                ? "flex min-h-0 flex-1 flex-col"
                : "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-4",
            )}
          >
            {documentReview &&
            documentReview.baseline.draft.title !==
              documentReview.prepared.title ? (
              <DocumentTitleReview
                original={documentReview.baseline.draft.title}
                replacement={documentReview.prepared.title}
              />
            ) : null}

            <Controller
              name="content"
              control={form.control}
              render={({ field, fieldState }) => (
                <div
                  className={cn(
                    "min-h-0 w-full min-w-0 overflow-hidden",
                    isZenMode ? "flex flex-1" : "lg:flex lg:flex-1",
                  )}
                >
                  <TiptapEditor
                    onEditorReady={setAssistantEditor}
                    value={field.value ?? emptyDocument()}
                    onChange={field.onChange}
                    placeholder="What do you want to remember?"
                    id="form-edit-note-content"
                    aria-invalid={fieldState.invalid}
                    imageUploadContext="notes"
                    noteLinks={{
                      sourceNoteId: note.id,
                      targets: connections.data ?? null,
                      navigate: (href) =>
                        startNavTransition(() => router.push(href)),
                    }}
                    className={cn(
                      "w-full min-w-0 overflow-hidden",
                      isZenMode
                        ? "flex min-h-0 flex-1 flex-col"
                        : "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col",
                      documentReview && "hidden lg:hidden",
                    )}
                    contentClassName={cn(
                      "w-full min-w-0 overflow-x-hidden sm:[--editor-gutter:1.5rem]",
                      isZenMode
                        ? "min-h-0 max-h-none flex-1 overflow-y-auto"
                        : "min-h-[60svh] lg:min-h-0 lg:max-h-none lg:flex-1 lg:overflow-y-auto",
                    )}
                    onImageUploadPendingChange={setIsImageUploading}
                  />
                  {documentReview ? (
                    <NoteDocumentReview
                      proposal={documentReview}
                      disabled={isImageUploading}
                    />
                  ) : null}
                  {fieldState.invalid ? (
                    <FieldError className="mt-2" errors={[fieldState.error]} />
                  ) : null}
                </div>
              )}
            />
          </form>
          {!isZenMode ? <NoteLinkedFrom connections={connections} /> : null}
        </div>
      </AppPageContainer>
    </>
  );
}
