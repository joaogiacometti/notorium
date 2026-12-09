import { z } from "zod";
import {
  cardFaceMarkdown,
  folderPathInputSchema,
} from "@/features/assistant/edit-contract";
import { editToolInputObject } from "@/features/assistant/edit-guards";
import { EDITOR_MARKDOWN_RULE } from "@/lib/ai/prompt-rules";
import { LIMITS } from "@/lib/config/limits";

const cardFace = (limit: number) =>
  cardFaceMarkdown(limit).refine((value) => value.trim() !== "", {
    message: "Empty card face; expected Markdown text",
  });

const proposedFlashcardSchema = editToolInputObject(
  {
    front: cardFace(LIMITS.flashcardFrontMax).describe(
      "The front in Markdown: one question or task.",
    ),
    back: cardFace(LIMITS.flashcardBackMax).describe(
      "The back in Markdown. In a list, indent a block equation under the item it belongs to.",
    ),
  },
  " in each card",
);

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
