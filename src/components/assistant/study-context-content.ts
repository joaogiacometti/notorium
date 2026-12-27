import type { StudyContext } from "@/features/assistant/study-context";
import { STUDY_CONTEXT_MAX_CHARS } from "@/features/assistant/study-context";
import {
  type ConceptMapContent,
  conceptMapText,
} from "@/features/concept-maps/contract";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { questionFront } from "@/features/flashcards/parts";
import { clozeAnswers, withoutClozes } from "@/lib/editor/cloze";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToModelMarkdown } from "@/lib/editor/document-markdown";

/** Build a bounded, image-safe snapshot of an unsaved note.
 * @example buildDocumentContext("note", title, folderPath, content);
 */
export function buildDocumentContext(
  kind: "note",
  title: string,
  folderPath: string,
  content: RichTextDocument,
): Extract<StudyContext, { kind: "note" }> {
  const text = documentToModelMarkdown(content);
  return {
    kind,
    title,
    folderPath,
    content: text.slice(0, STUDY_CONTEXT_MAX_CHARS),
    partial: text.length > STUDY_CONTEXT_MAX_CHARS,
  };
}

/** Build a bounded snapshot of a concept map's links and ideas.
 * @example buildConceptMapContext(title, folderPath, content);
 */
export function buildConceptMapContext(
  title: string,
  folderPath: string,
  content: ConceptMapContent,
): Extract<StudyContext, { kind: "concept-map" }> {
  const text = conceptMapText(content);
  return {
    kind: "concept-map",
    title,
    folderPath,
    content: text.slice(0, STUDY_CONTEXT_MAX_CHARS),
    partial: text.length > STUDY_CONTEXT_MAX_CHARS,
  };
}

type ReviewContextCard = Pick<
  FlashcardReviewEntity,
  "type" | "part" | "front" | "back" | "occlusion"
>;

/** Snapshot the card, marking the answer hidden until the session reveals it.
 * @example buildReviewContext(card, folderPath, false);
 */
export function buildReviewContext(
  card: ReviewContextCard,
  folderPath: string,
  revealed: boolean,
): Extract<StudyContext, { kind: "review" }> {
  const { front, back } = reviewFaces(card);
  return {
    kind: "review",
    folderPath,
    front,
    ...(revealed ? { back } : { hiddenBack: back }),
  };
}

/** The asked question and its answer as text, whatever the card's type. */
function reviewFaces(card: ReviewContextCard): { front: string; back: string } {
  if (card.type === "image_occlusion") {
    // The answer is only in the picture, so the model must not guess it.
    return {
      front:
        "(picture with one covered area to recall; the picture is not available here)",
      back: "(shown only in the picture)",
    };
  }
  const question = questionFront(card, card.part, false, "[…]");
  return {
    front: documentToModelMarkdown(withoutClozes(question)),
    back:
      card.type === "cloze"
        ? clozeAnswers(card.front, card.part).join("; ")
        : documentToModelMarkdown(card.back),
  };
}

/** Where a PDF snapshot's text came from: a selection or the visible page. */
export interface PdfStudyText {
  page: number;
  scope: "selection" | "page";
  text: string;
}

/** Build a bounded snapshot of a PDF's selected or visible text.
 * @example buildPdfContext(pdf, folderPath, { page: 3, scope: "page", text });
 */
export function buildPdfContext(
  pdf: { id: string; title: string },
  folderPath: string,
  source: PdfStudyText,
): Extract<StudyContext, { kind: "pdf" }> {
  return {
    kind: "pdf",
    documentId: pdf.id,
    title: pdf.title,
    folderPath,
    content: source.text.slice(0, STUDY_CONTEXT_MAX_CHARS),
    partial: source.text.length > STUDY_CONTEXT_MAX_CHARS,
    page: source.page,
    scope: source.scope,
  };
}

/** Where an EPUB snapshot's text came from: a selection or what is on screen. */
interface EpubStudyText {
  chapter?: string;
  scope: "selection" | "view";
  text: string;
}

/** Build a bounded snapshot of an EPUB's selected or visible text.
 * @example buildEpubContext(book, folderPath, { chapter: "I", scope: "view", text });
 */
export function buildEpubContext(
  book: { id: string; title: string },
  folderPath: string,
  source: EpubStudyText,
): Extract<StudyContext, { kind: "epub" }> {
  return {
    kind: "epub",
    documentId: book.id,
    title: book.title,
    folderPath,
    content: source.text.slice(0, STUDY_CONTEXT_MAX_CHARS),
    partial: source.text.length > STUDY_CONTEXT_MAX_CHARS,
    ...(source.chapter ? { chapter: source.chapter.slice(0, 200) } : {}),
    scope: source.scope,
  };
}
