import { z } from "zod";
import type {
  TriageDraft,
  TriageDraftRequest,
  TriageDraftResult,
} from "@/features/flashcard-triage/contract";
import { clipModelText } from "@/features/flashcard-triage/text";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { LIMITS } from "@/lib/config/limits";

// Lenient on purpose, like the report: long faces are clipped and incomplete
// drafts dropped while resolving, rather than failing the whole call.
export const triageDraftsInputSchema = z.object({
  drafts: z
    .array(
      z.object({
        front: z.string().describe("The card's front, in Markdown."),
        back: z.string().describe("The card's back, in Markdown."),
      }),
    )
    .describe(
      `merge: exactly one, the card the group becomes. rewrite: the new card, or one card per item or question when splitting (at most ${LIMITS.flashcardTriageSplitMax}).`,
    ),
});

export type TriageDraftsInput = z.infer<typeof triageDraftsInputSchema>;

/**
 * The model's drafts as documents the editor opens: drafts missing a face are
 * skipped, a merge keeps its first, and a split keeps up to the cap.
 *
 * @example
 * const result = resolveTriageDrafts(input, "rewrite");
 */
export function resolveTriageDrafts(
  input: TriageDraftsInput,
  kind: TriageDraftRequest["suggestion"]["kind"],
): TriageDraftResult {
  const drafts = input.drafts.flatMap((draft): TriageDraft[] => {
    const front = clipModelText(
      draft.front,
      LIMITS.flashcardTriageDraftMaxChars,
    );
    const back = clipModelText(draft.back, LIMITS.flashcardTriageDraftMaxChars);
    return front && back
      ? [
          {
            front: modelMarkdownToDocument(front),
            back: modelMarkdownToDocument(back),
          },
        ]
      : [];
  });
  return {
    drafts: drafts.slice(
      0,
      kind === "merge" ? 1 : LIMITS.flashcardTriageSplitMax,
    ),
  };
}
