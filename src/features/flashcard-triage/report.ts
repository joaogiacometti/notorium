import { z } from "zod";
import type {
  FlashcardTriageResult,
  TriageCard,
  TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import { clipModelText } from "@/lib/ai/model-text";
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
          .optional()
          .describe("merge only: refs of the cards to merge into `card`."),
        concept: z
          .string()
          .optional()
          .describe(
            "rewrite only: the recall target the new card asks, as a short phrase; when splitting, what the new cards each ask.",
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
 * batch cards, and a merge needs a batch card and one to a few other cards.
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
    const reason = clipModelText(
      item.reason,
      LIMITS.flashcardTriageReasonMaxChars,
    );

    if (item.kind === "merge") {
      // Refs resolve to one object per card, so equal cards are the same one.
      const duplicates = uniqueItems(
        (item.duplicates ?? []).flatMap((ref) => available(ref) ?? []),
      ).filter((duplicate) => duplicate.id !== card.id);
      const group = [card, ...duplicates];
      if (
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
      });
      continue;
    }

    if (!batchIds.has(card.id)) continue;
    if (item.kind === "archive") {
      used.add(card.id);
      suggestions.push({ kind: "archive", card, reason });
      continue;
    }
    const concept = clipModelText(
      item.concept ?? "",
      LIMITS.flashcardTriageConceptMaxChars,
    );
    // A rewrite without its concept is dropped, not archived: it may be about
    // a card worth keeping that is only badly written.
    if (!concept) continue;
    used.add(card.id);
    suggestions.push({ kind: "rewrite", card, concept, reason });
  }

  return { suggestions };
}
