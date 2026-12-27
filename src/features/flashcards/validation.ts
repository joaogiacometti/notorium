import { z } from "zod";
import {
  FLASHCARD_SIDES,
  type FlashcardSide,
  flashcardTypeSchema,
} from "@/features/flashcards/card-type";
import { imageOcclusionSchema } from "@/features/flashcards/image-occlusion";
import {
  type FlashcardQuestions,
  flashcardImageSources,
} from "@/features/flashcards/parts";
import { folderPathSchema } from "@/features/folders/validation";
import { LIMITS } from "@/lib/config/limits";
import { clozeNumbers, clozeQuestion, withoutClozes } from "@/lib/editor/cloze";
import {
  documentHasContent,
  documentNodes,
  documentText,
  emptyDocument,
  type RichTextDocument,
} from "@/lib/editor/document";
import { internalAttachmentPathnames } from "@/lib/editor/document-content";
import { richTextDocumentSchema } from "@/lib/editor/document-schema";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination/page-size";
import {
  bulkIdsSchema,
  idSchema,
  optionalBulkIdsSchema,
} from "@/lib/validations/schemas";
import { flashcardManageFilterSchema } from "./manage-filter";

const folderIdField = z.string().min(1, "Folder is required.");

type FlashcardContentForm = FlashcardQuestions & { back: RichTextDocument };

interface FieldProblem {
  field: "front" | "back" | "occlusion";
  message: string;
}

/** The card with only what its type has, whatever else was sent along. */
function keepOwnContent<T extends FlashcardContentForm>(value: T): T {
  const [front, back] = (["front", "back"] as const).map((side) => {
    if (!FLASHCARD_SIDES[value.type].includes(side)) return emptyDocument();
    return value.type === "cloze" ? value[side] : withoutClozes(value[side]);
  });
  const occlusion = value.type === "image_occlusion" ? value.occlusion : null;
  return { ...value, front, back, occlusion };
}

/**
 * Why a card could not be asked or answered, by the field to fix.
 *
 * @example flashcardContentProblems({ type: "cloze", front, back, occlusion: null }); // []
 */
export function flashcardContentProblems(
  card: FlashcardContentForm,
): FieldProblem[] {
  if (card.type === "image_occlusion") return pictureProblems(card);
  if (card.type === "cloze")
    return [
      ...textProblems("front", "Text", card.front, LIMITS.flashcardFrontMax),
      ...(documentHasContent(card.front) ? blankProblems(card.front) : []),
    ];
  return [
    ...textProblems("front", "Front", card.front, LIMITS.flashcardFrontMax),
    ...textProblems("back", "Back", card.back, LIMITS.flashcardBackMax),
  ];
}

function textProblems(
  field: FlashcardSide,
  label: string,
  value: RichTextDocument,
  max: number,
): FieldProblem[] {
  if (!documentHasContent(value))
    return [{ field, message: `${label} is required.` }];
  return documentText(value).length > max
    ? [
        {
          field,
          message: `${label} must be at most ${max.toLocaleString("en-US")} characters.`,
        },
      ]
    : [];
}

function pictureProblems({ occlusion }: FlashcardContentForm): FieldProblem[] {
  if (!occlusion) return [{ field: "occlusion", message: "Add a picture." }];
  return occlusion.areas.length > 0
    ? []
    : [
        {
          field: "occlusion",
          message: "Cover at least one part of the picture.",
        },
      ];
}

function blankProblems(front: RichTextDocument): FieldProblem[] {
  const numbers = clozeNumbers(front);
  if (numbers.length === 0)
    return [
      { field: "front", message: "Put {{ }} around the words to recall." },
    ];
  if (numbers.length > LIMITS.flashcardPartsMax)
    return [
      {
        field: "front",
        message: `A cloze can have at most ${LIMITS.flashcardPartsMax} blanks.`,
      },
    ];
  // A blank alone asks nothing; the words around it do.
  return numbers.every((number) => hasContextAround(front, number))
    ? []
    : [
        {
          field: "front",
          message: "Leave some words outside the blank, so it asks something.",
        },
      ];
}

function hasContextAround(front: RichTextDocument, number: number): boolean {
  const context = clozeQuestion(front, number, "");
  return (
    /[\p{L}\p{N}]/u.test(documentText(context)) ||
    documentNodes(context).some((node) => node.type === "image")
  );
}

function withFlashcardRules<
  TSchema extends z.ZodType<
    FlashcardContentForm & { folderId: string; newFolderPath?: string }
  >,
>(schema: TSchema) {
  return schema.transform(keepOwnContent).superRefine((value, context) => {
    const report = (field: string, message: string) =>
      context.addIssue({ code: "custom", path: [field], message });
    for (const { field, message } of flashcardContentProblems(value))
      report(field, message);
    if (
      internalAttachmentPathnames(flashcardImageSources(value)).length >
      LIMITS.maxAttachmentsPerFlashcard
    )
      report(
        // On the last text the card has, below everything it counts.
        FLASHCARD_SIDES[value.type].at(-1) ?? "front",
        `Flashcard content can include at most ${LIMITS.maxAttachmentsPerFlashcard} attachments.`,
      );
    if (!value.folderId && !value.newFolderPath)
      report("folderId", "Folder is required.");
  });
}

// `newFolderPath` names a folder path to create when the card is saved; it
// comes from an accepted assistant suggestion, so nothing is created until
// the user saves. A picked `folderId` wins over it (see pendingNewFolderPath).
const createFlashcardObject = z.object({
  folderId: z.string(),
  newFolderPath: folderPathSchema.optional(),
  type: flashcardTypeSchema,
  /** The question of a basic card, or a cloze card's text with its blanks. */
  front: richTextDocumentSchema,
  /** The answer of a basic card; empty on every other type. */
  back: richTextDocumentSchema,
  /** The picture of an image occlusion card; null on every other type. */
  occlusion: imageOcclusionSchema.nullable(),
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

export type { FlashcardManageFilter } from "./manage-filter";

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
