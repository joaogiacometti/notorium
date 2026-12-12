import { z } from "zod";
import { STUDY_CONTEXT_MAX_CHARS } from "@/features/assistant/study-context";
import { FOLDER_PATH_MAX_CHARS } from "@/lib/config/limits";

// The captured note draft, checked on every send by always-loaded client state.
// Kept apart from the edit contract, which parses Markdown with the editor schema.

export const documentReference = z.string().min(1).max(100);
export const documentSessionFields = {
  sessionId: documentReference.describe(
    "Copy sessionId exactly from the current document draft, never history.",
  ),
  revision: z
    .number()
    .int()
    .nonnegative()
    .describe("Copy revision exactly from the current document draft."),
};
const draftFields = {
  ...documentSessionFields,
  title: z.string().max(200),
  partial: z.boolean(),
  folderPath: z.string().max(FOLDER_PATH_MAX_CHARS).optional(),
};

export const noteBlockSchema = z.object({
  id: documentReference,
  markdown: z.string().max(STUDY_CONTEXT_MAX_CHARS),
});
export const documentDraftSchema = z
  .object({
    kind: z.literal("note"),
    ...draftFields,
    blocks: z.array(noteBlockSchema).max(1000),
  })
  .refine(
    (draft) => JSON.stringify(draft.blocks).length <= STUDY_CONTEXT_MAX_CHARS,
    { message: "Expected document context within 12000 characters" },
  );

export type DocumentDraft = z.infer<typeof documentDraftSchema>;
export type NoteDraft = Extract<DocumentDraft, { kind: "note" }>;
