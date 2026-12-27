import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { emptyDocument } from "@/lib/editor/document";

interface CreateFlashcardResetOptions {
  keepFrontAfterSubmit: boolean;
  keepBackAfterSubmit: boolean;
}

export function getCreateFlashcardResetValues(
  values: FlashcardFormValues,
  options: CreateFlashcardResetOptions,
): FlashcardFormValues {
  return {
    folderId: values.folderId,
    speakFront: values.speakFront,
    type: values.type,
    front: options.keepFrontAfterSubmit ? values.front : emptyDocument(),
    back: options.keepBackAfterSubmit ? values.back : emptyDocument(),
    occlusion: null,
  };
}
