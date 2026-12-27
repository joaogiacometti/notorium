import { z } from "zod";
import { ASSISTANT_CARD_SIDE_MAX_CHARS } from "@/features/assistant/edit-fields";
import { editToolInputObject } from "@/features/assistant/edit-guards";
import { flashcardTypeSchema } from "@/features/flashcards/card-type";
import { EDITOR_MARKDOWN_RULE } from "@/lib/ai/prompt-rules";
import { FOLDER_PATH_MAX_CHARS, LIMITS } from "@/lib/config/limits";
import { clozesFromSyntax } from "@/lib/editor/cloze";
import { documentText, type RichTextDocument } from "@/lib/editor/document";
import { documentFromMarkdown } from "@/lib/editor/document-markdown";

/** A card face as Markdown, checked against the visible-text limit saved cards use. */
export const cardFaceMarkdown = (limit: number) =>
  z
    .string()
    .max(ASSISTANT_CARD_SIDE_MAX_CHARS)
    .refine(
      (value) => visibleLength(value) <= limit,
      `Expected rich text with at most ${limit} visible characters`,
    );

/** The braces and number of a blank are not text: only its answer counts. */
function visibleLength(markdown: string): number {
  const document = documentFromMarkdown(markdown);
  return documentText({
    ...document,
    content: clozesFromSyntax(document.content),
  }).length;
}

/** How a blank hides a formula, for every tool that writes cloze text. */
export const CLOZE_FORMULA_RULE =
  "A blank can also hide whole terms of an inline formula, as in $left = {{right}}$, but not a command's argument or part of a block equation.";

/** A folder path the model names, such as "Biology::Cells". */
export const folderPathInputSchema = z
  .string()
  .trim()
  .min(1)
  .max(FOLDER_PATH_MAX_CHARS);

/** Current unsaved editor content; empty fields and folder are allowed.
 * @example flashcardDraftSchema.parse({ sessionId: "draft-1", revision: 0, type: "basic", front: "", back: "" });
 */
export const flashcardDraftSchema = z.object({
  sessionId: z.string().min(1).max(100),
  revision: z.number().int().nonnegative(),
  type: flashcardTypeSchema,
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
      .describe(
        `Full replacement front in Markdown; omit to keep unchanged. On a cloze card, {{answer}} makes a new blank and {{c1::answer}} is an existing one: keep the number of every blank you do not change, since its review progress follows it. ${CLOZE_FORMULA_RULE} An image_occlusion card has no front, only a picture you cannot see.`,
      ),
    back: cardFaceMarkdown(LIMITS.flashcardBackMax)
      .optional()
      .describe(
        "Full replacement back in Markdown; omit to keep unchanged. Only basic cards have a back: a cloze card is answered inside its front. In a list, indent a block equation under the item it belongs to.",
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

export type NativeFlashcardDraft = Omit<FlashcardDraft, "front" | "back"> & {
  front: RichTextDocument;
  back: RichTextDocument;
};
