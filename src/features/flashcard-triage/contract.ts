import { z } from "zod";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import type {
  ActionErrorResult,
  ActionResult,
} from "@/lib/server/server-action-errors";
import { idSchema } from "@/lib/validations/schemas";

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

export type TriageSuggestion =
  | {
      kind: "merge";
      keep: TriageCard;
      duplicates: TriageCard[];
      reason: string;
      /** The one card the group becomes, saved in place of `keep`. */
      draft: TriageDraft;
    }
  | { kind: "archive"; card: TriageCard; reason: string }
  | {
      kind: "rewrite";
      card: TriageCard;
      concept: string;
      reason: string;
      /**
       * The replacement cards, one or several when the card is split; the old
       * card is archived once they are reviewed.
       */
      drafts: TriageDraft[];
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

/** A suggestion whose drafted card the user reviews before it is saved. */
export type DraftedSuggestion = Extract<
  TriageSuggestion,
  { kind: "merge" | "rewrite" }
>;

/**
 * A drafted card as the editor opens it: read aloud in review if a card it
 * replaces was, so saving it does not silently turn that off.
 *
 * @example
 * getCreateFlashcardFormValues(rewrite.card.folderId, triageDraft(rewrite, 2));
 */
export function triageDraft(suggestion: DraftedSuggestion, index = 0) {
  const draft =
    suggestion.kind === "merge" ? suggestion.draft : suggestion.drafts[index];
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
