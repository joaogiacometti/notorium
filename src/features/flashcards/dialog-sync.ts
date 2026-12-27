import {
  type FlashcardFormValues,
  pendingNewFolderPath,
} from "@/features/flashcards/validation";
import { documentsEqual } from "@/lib/editor/document-schema";
import { documentSnapshot } from "@/lib/editor/document-snapshot";

interface FlashcardDialogSyncOptions<TValues extends FlashcardFormValues> {
  open: boolean;
  wasOpen: boolean;
  previousValues: TValues | null;
  nextValues: TValues;
}

/**
 * Whether two form states hold the same card: one place to list the fields,
 * so a new card field counts as a change everywhere.
 *
 * @example flashcardFormValuesEqual(saved, current);
 */
export function flashcardFormValuesEqual(
  a: FlashcardFormValues,
  b: FlashcardFormValues,
): boolean {
  return (
    a.id === b.id &&
    a.folderId === b.folderId &&
    a.type === b.type &&
    pendingNewFolderPath(a) === pendingNewFolderPath(b) &&
    (a.speakFront ?? false) === (b.speakFront ?? false) &&
    documentsEqual(a.front, b.front) &&
    documentsEqual(a.back, b.back) &&
    documentSnapshot(a.occlusion) === documentSnapshot(b.occlusion)
  );
}

export function haveFlashcardDialogValuesChanged<
  TValues extends FlashcardFormValues,
>(previousValues: TValues | null, nextValues: TValues) {
  if (previousValues === null) {
    return true;
  }

  return !flashcardFormValuesEqual(previousValues, nextValues);
}

export function shouldSyncFlashcardDialogValues<
  TValues extends FlashcardFormValues,
>({
  open,
  wasOpen,
  previousValues,
  nextValues,
}: FlashcardDialogSyncOptions<TValues>) {
  if (!open) {
    return false;
  }

  if (!wasOpen) {
    return true;
  }

  return haveFlashcardDialogValuesChanged(previousValues, nextValues);
}
