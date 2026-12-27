import { z } from "zod";
import {
  CLOZE_FORMULA_RULE,
  cardFaceMarkdown,
  folderPathInputSchema,
} from "@/features/assistant/edit-contract";
import { editToolInputObject } from "@/features/assistant/edit-guards";
import { flashcardTypeSchema } from "@/features/flashcards/card-type";
import { modelClozes } from "@/lib/ai/model-cloze";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { EDITOR_MARKDOWN_RULE } from "@/lib/ai/prompt-rules";
import { LIMITS } from "@/lib/config/limits";
import { emptyDocument } from "@/lib/editor/document";

const proposedFlashcardSchema = editToolInputObject(
  {
    // A picture card needs a picture, which the assistant cannot make.
    type: flashcardTypeSchema
      .exclude(["image_occlusion"])
      .describe(
        "basic asks its front and answers on its back; cloze is a statement that asks each of its blanks. Use basic unless the user wants cloze (fill-in-the-blank) cards.",
      ),
    front: cardFaceMarkdown(LIMITS.flashcardFrontMax).describe(
      `In Markdown: one question or task on a basic card; on a cloze card, the whole statement with {{answer}} around what to recall and enough words outside it to tell what is asked. ${CLOZE_FORMULA_RULE}`,
    ),
    back: cardFaceMarkdown(LIMITS.flashcardBackMax)
      .optional()
      .describe(
        "The answer of a basic card in Markdown; omit it on a cloze card. In a list, indent a block equation under the item it belongs to.",
      ),
  },
  " in each card",
);

/**
 * A proposed card's content as the editor opens it, with its blanks read.
 *
 * @example
 * getCreateFlashcardFormValues(null, proposedFlashcardContent(card));
 */
export function proposedFlashcardContent({
  type,
  front,
  back,
}: FlashcardProposalInput["cards"][number]) {
  const text = modelMarkdownToDocument(front);
  return {
    type,
    front:
      type === "cloze" ? { ...text, content: modelClozes(text.content) } : text,
    back: back ? modelMarkdownToDocument(back) : emptyDocument(),
  };
}

/**
 * New cards the assistant proposes in chat, in Markdown, converted to rich
 * text only when the user reviews them; all of them share one folder.
 *
 * @example
 * flashcardProposalInputSchema.parse({ folder: "Biology", cards: [{ front, back }] });
 */
export const flashcardProposalInputSchema = editToolInputObject(
  {
    folder: folderPathInputSchema.describe(
      "Folder for all the cards, names joined by ::. Use an exact path from listFolders, or a new path when no folder fits; a new path is created when the user creates the cards.",
    ),
    cards: z
      .array(proposedFlashcardSchema)
      .min(1)
      .max(LIMITS.flashcardDraftsMax)
      .describe(
        `Every card in one call, at most ${LIMITS.flashcardDraftsMax}.`,
      ),
  },
  "",
).describe(EDITOR_MARKDOWN_RULE);

/**
 * What the user did with each proposed card, in card order; the model sees it
 * with the next turn. "skipped" means the user sent a message before deciding,
 * so the card was not created; they may still create it later.
 *
 * @example
 * flashcardProposalOutputSchema.parse({ outcomes: ["created", "dismissed"] });
 */
export const flashcardProposalOutputSchema = z.object({
  outcomes: z
    .array(z.enum(["created", "dismissed", "skipped"]))
    .min(1)
    .max(LIMITS.flashcardDraftsMax),
});

export type FlashcardProposalInput = z.infer<
  typeof flashcardProposalInputSchema
>;
type FlashcardProposalOutput = z.infer<typeof flashcardProposalOutputSchema>;
export type FlashcardProposalOutcome =
  FlashcardProposalOutput["outcomes"][number];
