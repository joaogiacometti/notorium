import { z } from "zod";
import { editToolInputObject } from "@/features/assistant/edit-guards";
import { EDITOR_MARKDOWN_RULE } from "@/lib/ai/prompt-rules";
import { FOLDER_PATH_MAX_CHARS, LIMITS } from "@/lib/config/limits";
import { documentText, type RichTextDocument } from "@/lib/editor/document";
import { documentFromMarkdown } from "@/lib/editor/document-markdown";

/** Raw size cap for a card side sent to the assistant; the visible-text limit
 * is checked separately, as saved cards count it. Markdown needs room for
 * tables and syntax. */
export const ASSISTANT_CARD_SIDE_MAX_CHARS = 100_000;
/** A card face as Markdown, checked against the visible-text limit saved cards use. */
export const cardFaceMarkdown = (limit: number) =>
  z
    .string()
    .max(ASSISTANT_CARD_SIDE_MAX_CHARS)
    .refine(
      (value) => documentText(documentFromMarkdown(value)).length <= limit,
      `Expected rich text with at most ${limit} visible characters`,
    );

/** A folder path the model names, such as "Biology::Cells". */
export const folderPathInputSchema = z
  .string()
  .trim()
  .min(1)
  .max(FOLDER_PATH_MAX_CHARS);

/** Current unsaved editor content; empty fields and folder are allowed.
 * @example flashcardDraftSchema.parse({ sessionId: "draft-1", revision: 0, front: "", back: "" });
 */
export const flashcardDraftSchema = z.object({
  sessionId: z.string().min(1).max(100),
  revision: z.number().int().nonnegative(),
  front: cardFaceMarkdown(LIMITS.flashcardFrontMax),
  back: cardFaceMarkdown(LIMITS.flashcardBackMax),
  folderPath: z.string().max(FOLDER_PATH_MAX_CHARS).optional(),
});

/** Model replacements use Markdown, with images represented by placeholders.
 * @example flashcardEditsInputSchema.parse({ sessionId: "d", revision: 0, front: "Why?" });
 */
export const flashcardEditsInputSchema = editToolInputObject(
  {
    sessionId: z
      .string()
      .min(1)
      .max(100)
      .describe(
        "Copy sessionId exactly from the current flashcard draft, never history.",
      ),
    revision: z
      .number()
      .int()
      .nonnegative()
      .describe("Copy revision exactly from the current flashcard draft."),
    front: cardFaceMarkdown(LIMITS.flashcardFrontMax)
      .optional()
      .describe("Full replacement front in Markdown; omit to keep unchanged."),
    back: cardFaceMarkdown(LIMITS.flashcardBackMax)
      .optional()
      .describe(
        "Full replacement back in Markdown; omit to keep unchanged. In a list, indent a block equation under the item it belongs to.",
      ),
    folder: folderPathInputSchema
      .optional()
      .describe(
        "Full destination folder path, names joined by ::, to move the card. Use an exact path from listFolders, or a new path when no folder fits; a new path is created when the user saves. Omit to keep the folder.",
      ),
  },
  "",
)
  .refine(
    (value) =>
      value.front !== undefined ||
      value.back !== undefined ||
      value.folder !== undefined,
    { message: "Expected a front, back, or folder change" },
  )
  .describe(
    `Replace only requested fields; preserve unrelated content, formatting, and every image placeholder exactly. Never invent image URLs. ${EDITOR_MARKDOWN_RULE}`,
  );

const editOutcome = z.enum(["accepted", "discarded", "skipped", "stale"]);
export const flashcardEditsOutputSchema = z.object({
  front: editOutcome.optional(),
  back: editOutcome.optional(),
  folder: editOutcome.optional(),
});

export type FlashcardDraft = z.infer<typeof flashcardDraftSchema>;
export type FlashcardEditsInput = z.infer<typeof flashcardEditsInputSchema>;
export type FlashcardEditsOutput = z.infer<typeof flashcardEditsOutputSchema>;
export const FLASHCARD_TEXT_FIELDS = ["front", "back"] as const;
export const FLASHCARD_EDIT_FIELDS = [
  ...FLASHCARD_TEXT_FIELDS,
  "folder",
] as const;
export type FlashcardTextField = (typeof FLASHCARD_TEXT_FIELDS)[number];
export type FlashcardEditField = (typeof FLASHCARD_EDIT_FIELDS)[number];

export type NativeFlashcardDraft = Omit<FlashcardDraft, "front" | "back"> & {
  front: RichTextDocument;
  back: RichTextDocument;
};
