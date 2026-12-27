import type {
  FlashcardDraft,
  FlashcardEditsInput,
} from "@/features/assistant/edit-contract";
import {
  FLASHCARD_TEXT_FIELDS,
  type FlashcardTextField,
} from "@/features/assistant/edit-fields";
import {
  findDraftIdentityProblems,
  findImageReferenceProblems,
  imagePlaceholdersIn,
  isUnchangedMarkdown,
} from "@/features/assistant/edit-guards";
import { FLASHCARD_SIDES } from "@/features/flashcards/card-type";
import { folderPathSegments } from "@/features/folders/paths";
import { LIMITS } from "@/lib/config/limits";

/**
 * Every rule a flashcard draft proposal breaks against the draft the model was
 * shown, phrased as "<problem>; expected <shape>".
 *
 * @example
 * guardEditSchema(flashcardEditsInputSchema, [(input) => findFlashcardEditProblems(input, draft)]);
 */
export function findFlashcardEditProblems(
  input: FlashcardEditsInput,
  draft: FlashcardDraft,
): string[] {
  return [
    ...findDraftIdentityProblems(input, draft),
    ...FLASHCARD_TEXT_FIELDS.flatMap((field) =>
      input[field] !== undefined && !FLASHCARD_SIDES[draft.type].includes(field)
        ? [`${field} is not part of ${draft.type} cards; expected no ${field}`]
        : findFieldProblems(field, input[field], draft[field]),
    ),
    ...findFolderProblems(input.folder, draft.folderPath),
  ];
}

function findFolderProblems(
  proposed: string | undefined,
  current: string | undefined,
): string[] {
  if (proposed === undefined) return [];
  const segments = folderPathSegments(proposed);
  if (
    current !== undefined &&
    segments.join("::").toLowerCase() === current.toLowerCase()
  )
    return [
      "folder is the card's current folder; expected a different path, or omit folder",
    ];
  return findFolderPathProblems(proposed);
}

/**
 * Problems with a folder path the model proposed, by the limits folders
 * have, phrased as "<problem>; expected <shape>".
 *
 * @example
 * findFolderPathProblems("Biology::"); // ["folder has an empty name; expected names joined by ::"]
 */
export function findFolderPathProblems(path: string): string[] {
  const segments = folderPathSegments(path);
  if (segments.some((segment) => segment.length === 0))
    return ["folder has an empty name; expected names joined by ::"];
  if (segments.length > LIMITS.maxFolderNestingDepth)
    return [
      `folder is ${segments.length} levels deep; expected at most ${LIMITS.maxFolderNestingDepth}`,
    ];
  if (segments.some((segment) => segment.length > LIMITS.folderNameMax))
    return [
      `folder has a name over ${LIMITS.folderNameMax} characters; expected shorter names`,
    ];
  return [];
}

function findFieldProblems(
  field: FlashcardTextField,
  proposed: string | undefined,
  current: string,
): string[] {
  if (proposed === undefined) return [];
  if (isUnchangedMarkdown(proposed, current))
    return [
      `${field} keeps the current content; expected changed Markdown, or omit ${field}`,
    ];
  return findImageReferenceProblems(proposed, imagePlaceholdersIn(current)).map(
    (problem) => `${field}: ${problem}`,
  );
}
