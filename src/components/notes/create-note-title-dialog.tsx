"use client";

import { createNote } from "@/app/actions/notes";
import {
  type CreateDocumentDialogProps,
  CreateTitledDocumentDialog,
} from "@/components/documents/create-titled-document-dialog";
import { createNoteSchema } from "@/features/notes/validation";
import { emptyDocument } from "@/lib/editor/document";

const titleSchema = createNoteSchema.pick({ folderId: true, title: true });

export function CreateNoteTitleDialog(
  props: Readonly<CreateDocumentDialogProps>,
) {
  return (
    <CreateTitledDocumentDialog
      {...props}
      kindLabel="note"
      formId="form-create-note"
      titlePlaceholder="e.g. Chapter 3 Summary"
      schema={titleSchema}
      create={async (data) => {
        const result = await createNote({ ...data, content: emptyDocument() });
        return result.success ? { ...result, id: result.noteId } : result;
      }}
    />
  );
}
