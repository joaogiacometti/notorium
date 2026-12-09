import type { FlashcardDraft } from "@/features/assistant/edit-contract";
import {
  findImageReferenceProblems,
  hasSameWords,
} from "@/features/assistant/edit-guards";
import { findFolderPathProblems } from "@/features/assistant/flashcard-edit-rules";
import type { FlashcardProposalInput } from "@/features/assistant/flashcard-proposal-contract";
import type { StudyContext } from "@/features/assistant/study-context";

type ReviewContext = Extract<StudyContext, { kind: "review" }>;

// Phrases that only make sense with the source or chat at hand, such as
// "according to the note". Narrow on purpose: "the note" alone is music theory.
const SOURCE_REFERENCE =
  /\b(?:according to|(?:described|stated|mentioned|given|shown) in) (?:the|this|that|your) (?:note|text|passage|source|material|reading|excerpt|document|chat|conversation|lesson)\b|\bin this (?:note|text|passage|excerpt|document|chat|conversation|lesson)\b|\b(?:the|this) (?:note|text|passage|excerpt|document|lesson)'s (?:account|description|explanation|example|words|terms)\b/i;

/**
 * Every rule a flashcard proposal breaks, phrased as "<problem>; expected
 * <shape>": a malformed folder path; an image, which new cards cannot carry;
 * a card that points at the material or chat it came from (it is reviewed long
 * after, without them); and a copy of a card the user already has: the card
 * under review, whose answer may still be hidden, or the card open in the
 * editor, which saving the editor creates. A copy usually means "make cards"
 * was resolved against that card instead of the conversation. Only fronts with
 * the same words count as copies: a narrower card on the same topic shares
 * most of them.
 *
 * @example
 * guardEditSchema(flashcardProposalInputSchema, [(input) => findFlashcardProposalProblems(input, { review, draft })]);
 */
export function findFlashcardProposalProblems(
  input: FlashcardProposalInput,
  current: { review?: ReviewContext; draft?: FlashcardDraft },
): string[] {
  const { review, draft } = current;
  return [
    ...findFolderPathProblems(input.folder),
    ...input.cards.flatMap((card, index) => {
      const faces = `${card.front}\n${card.back}`;
      const problems: string[] = [];
      if (findImageReferenceProblems(faces, []).length > 0)
        problems.push(
          `Card ${index + 1} has an image; expected text only, since new cards cannot include images`,
        );
      if (SOURCE_REFERENCE.test(faces))
        problems.push(
          `Card ${index + 1} refers to the material or chat it came from; expected a card that makes sense on its own, without them`,
        );
      // Markdown on both sides; word comparison ignores syntax.
      if (review && hasSameWords(review.front, card.front))
        problems.push(
          `Card ${index + 1} asks what the card under review already asks, and the user already has that card; expected a card on the latest topic discussed in the conversation`,
        );
      if (draft && hasSameWords(draft.front, card.front))
        problems.push(
          `Card ${index + 1} copies the card open in the editor, which the user is already writing; expected only new cards, and change the open card with proposeFlashcardEdits`,
        );
      return problems;
    }),
  ];
}
