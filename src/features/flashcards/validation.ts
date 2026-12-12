import { z } from "zod";
import { folderPathSchema } from "@/features/folders/validation";
import { LIMITS } from "@/lib/config/limits";
import {
  documentHasContent,
  documentText,
  type RichTextDocument,
} from "@/lib/editor/document";
import { countInternalAttachmentImages } from "@/lib/editor/document-content";
import { richTextDocumentSchema } from "@/lib/editor/document-schema";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination/page-size";
import {
  bulkIdsSchema,
  idSchema,
  optionalBulkIdsSchema,
} from "@/lib/validations/schemas";

export const flashcardFrontSchema = richTextDocumentSchema
  .refine((value) => documentHasContent(value), "Front is required.")
  .refine(
    (value) => documentText(value).length <= LIMITS.flashcardFrontMax,
    "Front must be at most 1,000 characters.",
  );

export const flashcardBackSchema = richTextDocumentSchema
  .refine((value) => documentHasContent(value), "Back is required.")
  .refine(
    (value) => documentText(value).length <= LIMITS.flashcardBackMax,
    "Back must be at most 4,000 characters.",
  );

const folderIdField = z.string().min(1, "Folder is required.");

function withFlashcardRules<
  TSchema extends z.ZodType<{
    front: RichTextDocument;
    back: RichTextDocument;
    folderId: string;
    newFolderPath?: string;
  }>,
>(schema: TSchema) {
  return schema
    .refine(
      (value) =>
        countInternalAttachmentImages(value.front) +
          countInternalAttachmentImages(value.back) <=
        LIMITS.maxAttachmentsPerFlashcard,
      {
        path: ["back"],
        message: `Flashcard content can include at most ${LIMITS.maxAttachmentsPerFlashcard} attachments.`,
      },
    )
    .refine((value) => value.folderId.length > 0 || value.newFolderPath, {
      path: ["folderId"],
      message: "Folder is required.",
    });
}

// `newFolderPath` names a folder path to create when the card is saved; it
// comes from an accepted assistant suggestion, so nothing is created until
// the user saves. A picked `folderId` wins over it (see pendingNewFolderPath).
const createFlashcardObject = z.object({
  folderId: z.string(),
  newFolderPath: folderPathSchema.optional(),
  front: flashcardFrontSchema,
  back: flashcardBackSchema,
  // Optional so a save from a client built before this field (mid-deploy)
  // still validates and leaves the stored value unchanged.
  speakFront: z.boolean().optional(),
});

export const createFlashcardSchema = withFlashcardRules(createFlashcardObject);

export type CreateFlashcardForm = z.infer<typeof createFlashcardSchema>;

/**
 * New cards saved together, as the AI drafts them for one review list: a
 * triage rewrite's split, or the assistant's proposed cards.
 */
export const flashcardBatchSchema = z
  .array(createFlashcardSchema)
  .min(1)
  .max(LIMITS.flashcardDraftsMax);

export const createFlashcardsSchema = z.object({ cards: flashcardBatchSchema });

export type CreateFlashcardsForm = z.infer<typeof createFlashcardsSchema>;

export const editFlashcardSchema = withFlashcardRules(
  createFlashcardObject.extend({ id: idSchema }),
);

export type EditFlashcardForm = z.infer<typeof editFlashcardSchema>;

// Shape the flashcard editors bind to: the create payload plus the id an
// existing card carries.
export const flashcardFormSchema = withFlashcardRules(
  createFlashcardObject.extend({ id: z.string().optional() }),
);

export type FlashcardFormValues = z.infer<typeof flashcardFormSchema>;

/**
 * The folder path a save creates: only while no existing folder is picked, so
 * picking or creating a folder needs no cleanup of an earlier suggestion.
 * @example pendingNewFolderPath({ folderId: "", newFolderPath: "CS::OOP" }); // "CS::OOP"
 */
export function pendingNewFolderPath(values: {
  folderId: string;
  newFolderPath?: string;
}): string | undefined {
  return values.folderId ? undefined : values.newFolderPath;
}

/**
 * Form values after a save: the card's saved folder, with any created path
 * now an existing folder.
 * @example adoptSavedFolder(values, savedCard);
 */
export function adoptSavedFolder<TValues extends FlashcardFormValues>(
  values: TValues,
  saved: { folderId: string | null },
): TValues {
  return {
    ...values,
    folderId: saved.folderId ?? "",
    newFolderPath: undefined,
  };
}

export const deleteFlashcardSchema = z.object({
  id: idSchema,
});

export type DeleteFlashcardForm = z.infer<typeof deleteFlashcardSchema>;

export const bulkDeleteFlashcardsSchema = z.object({
  ids: bulkIdsSchema,
});

export type BulkDeleteFlashcardsForm = z.infer<
  typeof bulkDeleteFlashcardsSchema
>;

export const bulkResetFlashcardsSchema = z.object({
  ids: bulkIdsSchema,
});

export type BulkResetFlashcardsForm = z.infer<typeof bulkResetFlashcardsSchema>;

export const bulkMoveFlashcardsSchema = z.object({
  ids: bulkIdsSchema,
  folderId: folderIdField,
});

export type BulkMoveFlashcardsForm = z.infer<typeof bulkMoveFlashcardsSchema>;

export const setFlashcardStudyLaterSchema = z.object({
  id: idSchema,
  studyLater: z.boolean(),
});

export type SetFlashcardStudyLaterForm = z.infer<
  typeof setFlashcardStudyLaterSchema
>;

export const bulkSetFlashcardsStudyLaterSchema = z.object({
  ids: bulkIdsSchema,
  studyLater: z.boolean(),
});

export type BulkSetFlashcardsStudyLaterForm = z.infer<
  typeof bulkSetFlashcardsStudyLaterSchema
>;

export const setFlashcardsArchivedSchema = z.object({
  ids: bulkIdsSchema,
  archived: z.boolean(),
});

export type SetFlashcardsArchivedForm = z.infer<
  typeof setFlashcardsArchivedSchema
>;

export const resetFlashcardSchema = z.object({
  id: idSchema,
});

export type ResetFlashcardForm = z.infer<typeof resetFlashcardSchema>;

export const flashcardManageFilterSchema = z.enum([
  "studyLater",
  "struggling",
  "archived",
  "all",
]);

/**
 * Which cards the manage table lists. No filter means the default: active
 * cards (not archived). `all` adds archived cards back.
 */
export type FlashcardManageFilter = z.infer<typeof flashcardManageFilterSchema>;

/**
 * Resolves a raw `filter` search param, dropping unknown values.
 *
 * Example: resolveFlashcardManageFilter("studyLater") // "studyLater"
 */
export function resolveFlashcardManageFilter(
  filter: string | undefined,
): FlashcardManageFilter | undefined {
  const parsed = flashcardManageFilterSchema.safeParse(filter);
  return parsed.success ? parsed.data : undefined;
}

export const flashcardsManageIdsQuerySchema = z.object({
  folderId: idSchema.optional(),
  folderIds: optionalBulkIdsSchema,
  search: z.string().trim().max(LIMITS.searchQueryMax).optional(),
  filter: flashcardManageFilterSchema.optional(),
});

export type FlashcardsManageIdsQueryInput = z.infer<
  typeof flashcardsManageIdsQuerySchema
>;

export const flashcardsManageQuerySchema =
  flashcardsManageIdsQuerySchema.extend({
    pageIndex: z.number().int().min(0).default(0),
    pageSize: z
      .number()
      .int()
      .min(LIMITS.pageSizeMin)
      .max(LIMITS.pageSizeMax)
      .default(DEFAULT_PAGE_SIZE),
  });

export type FlashcardsManageQueryInput = z.infer<
  typeof flashcardsManageQuerySchema
>;

/** Up to one URL-sized chunk of card ids, for reads about specific cards. */
export const flashcardIdsQuerySchema = z.object({
  ids: z.array(idSchema).min(1).max(LIMITS.flashcardContentsReadMax),
});

export const similarFlashcardsQuerySchema = z.object({
  front: z
    .string()
    .trim()
    .min(LIMITS.similarFlashcardFrontMinChars)
    .max(LIMITS.flashcardFrontMax),
});
