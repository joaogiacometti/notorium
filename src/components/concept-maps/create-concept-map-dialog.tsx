"use client";

import { createConceptMap } from "@/app/actions/concept-maps";
import {
  type CreateDocumentDialogProps,
  CreateTitledDocumentDialog,
} from "@/components/documents/create-titled-document-dialog";
import { createConceptMapSchema } from "@/features/concept-maps/validation";

export function CreateConceptMapDialog(
  props: Readonly<CreateDocumentDialogProps>,
) {
  return (
    <CreateTitledDocumentDialog
      {...props}
      kindLabel="concept map"
      formId="form-create-concept-map"
      titlePlaceholder="e.g. How do cells make energy?"
      schema={createConceptMapSchema}
      create={async (data) => {
        const result = await createConceptMap(data);
        return result.success ? { ...result, id: result.conceptMapId } : result;
      }}
    />
  );
}
