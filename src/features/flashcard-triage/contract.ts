import { z } from "zod";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import type {
  ActionErrorResult,
  ActionResult,
} from "@/lib/server/server-action-errors";
import { bulkIdsSchema, idSchema } from "@/lib/validations/schemas";

/** The cards to triage: the active ones among them, up to the batch cap. */
export const flashcardTriageRequestSchema = z.strictObject({
  intent: z.literal("triage-flashcards"),
  cardIds: z.array(idSchema).min(1).max(LIMITS.flashcardTriageBatchMax),
});

export type FlashcardTriageRequest = z.infer<
  typeof flashcardTriageRequestSchema
>;

/** Name of the tool whose output carries the triage result to the client. */
export const TRIAGE_TOOL_NAME = "reportTriage";

/** A card as triage judges and shows it. */
export interface TriageCard {
  id: string;
  frontText: string;
  backText: string;
  folderId: string;
  folderPath: string;
  /** Times the learner forgot it after learning it. */
  lapseCount: number;
  /** Review reads its front aloud; a card drafted from it keeps that. */
  speakFront: boolean;
}

/** A card the assistant drafted; the user edits and saves it. */
export interface TriageDraft {
  front: RichTextDocument;
  back: RichTextDocument;
}

/**
 * What triage found about a card. Analysis only judges; the cards that fix a
 * merge or rewrite are drafted separately, after analysis.
 */
export type TriageSuggestion =
  | {
      kind: "merge";
      keep: TriageCard;
      duplicates: TriageCard[];
      reason: string;
    }
  | { kind: "archive"; card: TriageCard; reason: string }
  | {
      kind: "rewrite";
      card: TriageCard;
      /** What the new card asks, or the cards it is split into. */
      concept: string;
      reason: string;
    };

export interface FlashcardTriageResult {
  suggestions: TriageSuggestion[];
}

/** Every card a suggestion is about: the card, or a merge's whole group. */
export function suggestionCards(suggestion: TriageSuggestion): TriageCard[] {
  return suggestion.kind === "merge"
    ? [suggestion.keep, ...suggestion.duplicates]
    : [suggestion.card];
}

/** A suggestion fixed by new cards, drafted separately after analysis. */
export type FixSuggestion = Extract<
  TriageSuggestion,
  { kind: "merge" | "rewrite" }
>;

/**
 * A suggestion with the cards drafted for it, for the user to review: a
 * merge's one card, or a rewrite's card or cards when it is split. The old
 * cards are replaced once they are saved.
 */
export type DraftedSuggestion = FixSuggestion & { drafts: TriageDraft[] };

const draftReasonSchema = z
  .string()
  .trim()
  .max(LIMITS.flashcardTriageReasonMaxChars);

/**
 * Ask for the cards that fix one suggestion. `cardIds` are its cards as
 * `suggestionCards` lists them: a merge's kept card first, or the one card a
 * rewrite replaces.
 */
export const triageDraftRequestSchema = z.strictObject({
  intent: z.literal("draft-triage-fix"),
  suggestion: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("merge"),
      cardIds: bulkIdsSchema.min(2).max(LIMITS.flashcardTriageMergeMax),
      reason: draftReasonSchema,
    }),
    z.strictObject({
      kind: z.literal("rewrite"),
      cardIds: z.tuple([idSchema]),
      concept: z
        .string()
        .trim()
        .min(1)
        .max(LIMITS.flashcardTriageConceptMaxChars),
      reason: draftReasonSchema,
    }),
  ]),
});

export type TriageDraftRequest = z.infer<typeof triageDraftRequestSchema>;

/** Name of the tool whose output carries the drafted cards to the client. */
export const TRIAGE_DRAFT_TOOL_NAME = "draftCards";

export interface TriageDraftResult {
  drafts: TriageDraft[];
}

/**
 * A drafted card as the editor opens it: read aloud in review if a card it
 * replaces was, so saving it does not silently turn that off.
 *
 * @example
 * getCreateFlashcardFormValues(rewrite.card.folderId, triageDraft(rewrite, 2));
 */
export function triageDraft(suggestion: DraftedSuggestion, index = 0) {
  const draft = suggestion.drafts[index];
  if (!draft) return undefined;
  return {
    ...draft,
    speakFront: suggestionCards(suggestion).some((card) => card.speakFront),
  };
}

export type MergeFlashcardsResult = ActionResult<{
  flashcard: FlashcardEntity;
}>;

/** A replacement that failed; `failedDrafts` names the cards that could not be saved. */
export type ReplaceFlashcardFailure = ActionErrorResult & {
  failedDrafts?: Array<{ index: number; error: ActionErrorResult }>;
};

export type ReplaceFlashcardResult =
  | { success: true; flashcards: FlashcardEntity[] }
  | ReplaceFlashcardFailure;
