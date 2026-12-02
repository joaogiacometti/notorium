import { KatexHtml } from "@/components/shared/katex-html";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentInlinePreview } from "@/lib/editor/document-content";

/** Enough to fill a short slot such as a table cell; the caller's CSS does the visible cut. */
const PREVIEW_MAX_LENGTH = 160;

/**
 * A document as running text with its math rendered, for list rows and
 * confirmation prompts. Rendering stops at a fixed budget so long cards don't
 * run KaTeX on formulas that would never be visible.
 *
 * @example
 * <DocumentInlinePreview value={flashcard.front} />
 */
export function DocumentInlinePreview({
  value,
}: Readonly<{ value: RichTextDocument }>) {
  const { segments, truncated } = documentInlinePreview(
    value,
    PREVIEW_MAX_LENGTH,
  );
  return (
    <>
      {segments.map((segment, index) =>
        segment.kind === "math" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are derived from the document and never reorder.
          <KatexHtml key={index} latex={segment.latex} display={false} />
        ) : (
          segment.text
        ),
      )}
      {truncated && "…"}
    </>
  );
}
