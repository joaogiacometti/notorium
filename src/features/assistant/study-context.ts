import { z } from "zod";
import { ASSISTANT_CARD_SIDE_MAX_CHARS } from "@/features/assistant/edit-fields";
import { FOLDER_PATH_MAX_CHARS } from "@/lib/config/limits";
import { idSchema } from "@/lib/validations/schemas";

export const STUDY_CONTEXT_MAX_CHARS = 12_000;
const documentFields = {
  title: z.string().max(200),
  folderPath: z.string().max(FOLDER_PATH_MAX_CHARS).optional(),
  content: z.string().max(STUDY_CONTEXT_MAX_CHARS),
  partial: z.boolean(),
};

/** Background material for the current study surface, never a write target.
 * @example studyContextSchema.parse({ kind: "note", title, content, partial: false });
 */
export const studyContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), ...documentFields }),
  // Each line is a link between two ideas, or an idea not linked yet.
  z.object({ kind: z.literal("concept-map"), ...documentFields }),
  // Text extracted from the user's selection or the visible page; empty when
  // that page has no text layer (scanned images).
  z.object({
    kind: z.literal("pdf"),
    ...documentFields,
    documentId: idSchema.optional(),
    page: z.number().int().positive(),
    scope: z.enum(["selection", "page"]),
    selectionChanged: z.boolean().optional(),
  }),
  // Book text from the user's selection or the part of the chapter on screen.
  z.object({
    kind: z.literal("epub"),
    ...documentFields,
    documentId: idSchema.optional(),
    chapter: z.string().max(200).optional(),
    scope: z.enum(["selection", "view"]),
    selectionChanged: z.boolean().optional(),
  }),
  // A quiz question with its options or written first try (never its answer
  // key or model answer until checked or the quiz is finished); checked
  // questions and results include answers and explanations.
  z.object({
    kind: z.literal("quiz"),
    ...documentFields,
    phase: z.enum(["question", "checked", "results"]),
  }),
  z.object({
    kind: z.literal("review"),
    folderPath: z.string().max(FOLDER_PATH_MAX_CHARS).optional(),
    front: z.string().max(ASSISTANT_CARD_SIDE_MAX_CHARS),
    back: z.string().max(ASSISTANT_CARD_SIDE_MAX_CHARS).optional(),
    // Ground hints and feedback in the card's unrevealed answer. The prompt
    // forbids disclosing it unless requested.
    hiddenBack: z.string().max(ASSISTANT_CARD_SIDE_MAX_CHARS).optional(),
  }),
]);
export type StudyContext = z.infer<typeof studyContextSchema>;
type ReaderContext = Extract<StudyContext, { kind: "pdf" | "epub" }>;

/**
 * Whether a reader's context is the user's own selection, which they can
 * drop and which the assistant is told about when it changes.
 *
 * @example isSelectionContext({ kind: "pdf", scope: "selection", … }); // true
 */
export function isSelectionContext(
  context: StudyContext | null | undefined,
): context is ReaderContext & { scope: "selection" } {
  return (
    (context?.kind === "pdf" || context?.kind === "epub") &&
    context.scope === "selection"
  );
}

/** Describe the exact material selected for the next message.
 * @example describeStudyContext({kind: "review", front: "Why?"});
 */
export function describeStudyContext(context: StudyContext): string {
  if (context.kind === "review")
    return `Using current review card · ${context.back === undefined ? "answer hidden" : "front and answer"}`;
  if (context.kind === "pdf") return describePdfContext(context);
  if (context.kind === "epub") return describeEpubContext(context);
  if (context.kind === "quiz") {
    const phaseLabel =
      context.phase === "question"
        ? "current question"
        : context.phase === "checked"
          ? "checked question"
          : "results";
    return `Using quiz: ${context.title || "Untitled"} · ${phaseLabel}${context.partial ? " · partial context" : ""}`;
  }
  const kind = context.kind === "concept-map" ? "concept map" : context.kind;
  return `Using ${kind}: ${context.title || "Untitled"}${context.partial ? " · partial context" : ""}`;
}

function describePdfContext(
  context: Extract<StudyContext, { kind: "pdf" }>,
): string {
  const partial = context.partial ? " · partial context" : "";
  if (context.scope === "selection") {
    return `Using selection · p. ${context.page}${partial} · “${previewText(context.content)}”`;
  }
  const source = `Using PDF: ${context.title || "Untitled"} · p. ${context.page}`;
  return context.content
    ? `${source}${partial}`
    : `${source} · no selectable text`;
}

function describeEpubContext(
  context: Extract<StudyContext, { kind: "epub" }>,
): string {
  const partial = context.partial ? " · partial context" : "";
  const chapter = context.chapter ? ` · ${context.chapter}` : "";
  if (context.scope === "selection") {
    return `Using selection${chapter}${partial} · “${previewText(context.content)}”`;
  }
  return `Using EPUB: ${context.title || "Untitled"}${chapter}${partial}`;
}

function previewText(content: string): string {
  const text = content.replace(/\s+/g, " ");
  return text.length > 80 ? `${text.slice(0, 80).trimEnd()}…` : text;
}
