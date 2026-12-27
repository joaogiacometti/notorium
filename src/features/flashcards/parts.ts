import type { FlashcardType } from "@/features/flashcards/card-type";
import type { ImageOcclusion } from "@/features/flashcards/image-occlusion";
import { clozeAnswer, clozeNumbers, clozeQuestion } from "@/lib/editor/cloze";
import { emptyDocument, type RichTextDocument } from "@/lib/editor/document";
import { documentImageSources } from "@/lib/editor/document-content";

/** The fields that decide what a card asks. */
export interface FlashcardQuestions {
  type: FlashcardType;
  front: RichTextDocument;
  occlusion: ImageOcclusion | null;
}

/**
 * The numbers of the questions a card asks, lowest first. Each one is
 * scheduled on its own: a basic card asks its front, a cloze card asks each
 * blank number, and an image occlusion card asks each hidden area.
 *
 * @example flashcardParts({ type: "basic", front, occlusion: null }); // [1]
 */
export function flashcardParts(card: FlashcardQuestions): number[] {
  if (card.type === "cloze") return clozeNumbers(card.front);
  if (card.type === "image_occlusion")
    return (card.occlusion?.areas ?? [])
      .map((area) => area.part)
      .sort((a, b) => a - b);
  return [1];
}

/**
 * The front as one question shows it. A cloze hides its asked blank behind
 * `blank` until the reveal fills it in; a basic card asks with the front as
 * written.
 *
 * @example questionFront(card, card.part, false); // "The capital of France is ?."
 */
export function questionFront(
  card: Pick<FlashcardQuestions, "type" | "front">,
  part: number,
  revealed: boolean,
  blank?: string,
): RichTextDocument {
  if (card.type !== "cloze") return card.front;
  return revealed
    ? clozeAnswer(card.front, part)
    : clozeQuestion(card.front, part, blank);
}

/**
 * What names a card in lists and prompts: its front, or a few words for a
 * picture, which has none.
 *
 * @example <DocumentInlinePreview value={flashcardTitle(flashcard)} />
 */
export function flashcardTitle({
  front,
  occlusion,
}: Pick<FlashcardQuestions, "front" | "occlusion">): RichTextDocument {
  if (!occlusion) return front;
  const count = occlusion.areas.length;
  const text = `Picture with ${count} hidden ${count === 1 ? "area" : "areas"}`;
  return {
    ...emptyDocument(),
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

/**
 * Every image a card shows, wherever its type keeps them. Uploads missing here
 * would be deleted as unused.
 *
 * @example flashcardImageSources(card); // ["/api/attachments/blob?…"]
 */
export function flashcardImageSources({
  front,
  back,
  occlusion,
}: Pick<FlashcardQuestions, "front" | "occlusion"> & {
  back: RichTextDocument;
}): string[] {
  return [
    ...(occlusion ? [occlusion.image.src] : []),
    ...documentImageSources(front),
    ...documentImageSources(back),
  ];
}
