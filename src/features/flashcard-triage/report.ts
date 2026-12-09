import { z } from "zod";
import type {
  FlashcardTriageResult,
  TriageCard,
  TriageDraft,
  TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { LIMITS } from "@/lib/config/limits";
import { uniqueItems } from "@/lib/utils";

// Lenient on purpose: a schema failure would lose the whole run, so lengths
// are truncated and unknown references dropped while resolving instead.
export const triageReportInputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        kind: z
          .enum(["merge", "archive", "rewrite"])
          .describe(
            "merge: same recall target as the duplicates; archive: low long-term value; rewrite: a fundamental idea in a low-value or badly formulated card.",
          ),
        card: z
          .string()
          .describe(
            "Ref of the card the suggestion is about; for merge, the card whose folder the merged card keeps.",
          ),
        duplicates: z
          .array(z.string())
          .describe("merge only: refs of the cards to merge into `card`."),
        concept: z
          .string()
          .describe(
            "rewrite only: the recall target the drafted card asks, as a short phrase.",
          ),
        drafts: z
          .array(
            z.object({
              front: z.string().describe("The card's front, in Markdown."),
              back: z.string().describe("The card's back, in Markdown."),
            }),
          )
          .describe(
            `merge: exactly one, the card the group becomes. rewrite: the new card, or one card per item when splitting (at most ${LIMITS.flashcardTriageSplitMax}). archive: empty.`,
          ),
        reason: z
          .string()
          .describe(
            "One short sentence the learner reads before deciding; never mention refs.",
          ),
      }),
    )
    .describe("Only cards that need action; omitted cards are kept."),
});

export type TriageReportInput = z.infer<typeof triageReportInputSchema>;

/** Model-facing ref of each card: `A` for the batch, `B` for candidates. */
export function triageRefs(
  batch: FlashcardTriageBatch,
): Map<string, TriageCard> {
  return new Map([
    ...batch.cards.map((card, index) => [`A${index + 1}`, card] as const),
    ...batch.candidates.map((card, index) => [`B${index + 1}`, card] as const),
  ]);
}

/**
 * Turn the model's report into suggestions the user can act on. Each card
 * takes part in at most one suggestion; archive and rewrite apply only to
 * batch cards, and a merge needs a batch card, one to a few other cards, and
 * the drafted card they become.
 *
 * @example
 * const result = resolveTriageReport(input, batch);
 */
export function resolveTriageReport(
  input: TriageReportInput,
  batch: FlashcardTriageBatch,
): FlashcardTriageResult {
  const refs = triageRefs(batch);
  const batchIds = new Set(batch.cards.map((card) => card.id));
  const used = new Set<string>();
  const suggestions: TriageSuggestion[] = [];
  const available = (ref: string) => {
    const card = refs.get(ref.trim());
    return card && !used.has(card.id) ? card : undefined;
  };

  for (const item of input.suggestions) {
    const card = available(item.card);
    if (!card) continue;
    const reason = clip(item.reason, LIMITS.flashcardTriageReasonMaxChars);
    const drafts = resolveDrafts(item);
    const draft = drafts[0];

    if (item.kind === "merge") {
      // Refs resolve to one object per card, so equal cards are the same one.
      const duplicates = uniqueItems(
        item.duplicates.flatMap((ref) => available(ref) ?? []),
      ).filter((duplicate) => duplicate.id !== card.id);
      const group = [card, ...duplicates];
      if (
        !draft ||
        duplicates.length === 0 ||
        group.length > LIMITS.flashcardTriageMergeMax ||
        !group.some((c) => batchIds.has(c.id))
      ) {
        continue;
      }
      for (const member of group) used.add(member.id);
      suggestions.push({
        kind: "merge",
        keep: card,
        duplicates,
        reason,
        draft,
      });
      continue;
    }

    if (!batchIds.has(card.id)) continue;
    if (item.kind === "archive") {
      used.add(card.id);
      suggestions.push({ kind: "archive", card, reason });
      continue;
    }
    const concept = clip(item.concept, LIMITS.flashcardTriageConceptMaxChars);
    // A rewrite without its draft is dropped, not archived: it may be about a
    // card worth keeping that is only badly written.
    if (!concept || drafts.length === 0) continue;
    used.add(card.id);
    suggestions.push({
      kind: "rewrite",
      card,
      concept,
      reason,
      drafts: drafts.slice(0, LIMITS.flashcardTriageSplitMax),
    });
  }

  return { suggestions };
}

// Drafts with both faces, as documents; an incomplete one is skipped.
function resolveDrafts(
  item: TriageReportInput["suggestions"][number],
): TriageDraft[] {
  return item.drafts.flatMap((draft) => {
    const front = clip(draft.front, LIMITS.flashcardTriageDraftMaxChars);
    const back = clip(draft.back, LIMITS.flashcardTriageDraftMaxChars);
    return front && back
      ? [
          {
            front: modelMarkdownToDocument(front),
            back: modelMarkdownToDocument(back),
          },
        ]
      : [];
  });
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}
