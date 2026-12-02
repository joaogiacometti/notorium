import type { RichTextDocument } from "@/lib/editor/document";
import { documentInlinePreview } from "@/lib/editor/document-content";
import { foldSearchText } from "@/lib/search/fold";
import { searchSnippetWindow } from "@/lib/search/highlight";

type SnippetSegment = ReturnType<
  typeof documentInlinePreview
>["segments"][number];

/**
 * A search preview of a document: the `maxLength` window around the first match
 * (or the opening when nothing matches), as text and whole formulas. A formula
 * counts as the LaTeX it is searched by, so a match inside math still centres
 * the window; any formula the window touches is kept whole, never split.
 *
 * @example
 * documentSearchSnippet(doc, "gaussian", 80); // { segments, before: false, after: true }
 */
export function documentSearchSnippet(
  value: RichTextDocument,
  query: string,
  maxLength: number,
) {
  const all = documentInlinePreview(value, Number.POSITIVE_INFINITY).segments;
  const flat = all
    .map((segment) => (segment.kind === "text" ? segment.text : segment.latex))
    .join("");
  const normalizedQuery = query.trim();
  const matchIndex = normalizedQuery
    ? foldSearchText(flat).indexOf(foldSearchText(normalizedQuery))
    : -1;
  const { start, end } = searchSnippetWindow(
    flat.length,
    matchIndex,
    normalizedQuery.length,
    maxLength,
  );

  const segments: SnippetSegment[] = [];
  // The shown range: a formula the window touches widens it to its own edges.
  let shownStart = start;
  let shownEnd = end;
  let offset = 0;
  for (const segment of all) {
    const from = offset;
    offset +=
      segment.kind === "text" ? segment.text.length : segment.latex.length;
    if (offset <= start || from >= end) continue;
    if (segment.kind === "math") {
      shownStart = Math.min(shownStart, from);
      shownEnd = Math.max(shownEnd, offset);
    }
    segments.push(
      segment.kind === "math"
        ? segment
        : {
            kind: "text",
            text: segment.text.slice(Math.max(0, start - from), end - from),
          },
    );
  }

  const first = segments[0];
  if (first?.kind === "text") first.text = first.text.trimStart();
  const last = segments.at(-1);
  if (last?.kind === "text") last.text = last.text.trimEnd();
  return {
    segments: segments.filter(
      (segment) => segment.kind === "math" || segment.text,
    ),
    before: shownStart > 0,
    after: shownEnd < flat.length,
  };
}
