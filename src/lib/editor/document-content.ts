import type { JSONContent } from "@tiptap/core";
import {
  documentInlineParts,
  documentNodes,
  type RichTextDocument,
} from "@/lib/editor/document";

export function documentUniquenessText(value: RichTextDocument): string {
  function text(node: JSONContent): string {
    if (node.type === "image") {
      const src = node.attrs?.src ?? "";
      let normalized = src;
      try {
        normalized = new URL(src).toString();
      } catch {}
      return ` image:${normalized} `;
    }
    if (node.type === "text") return node.text ?? "";
    if (node.type === "noteLink") return node.attrs?.label ?? "";
    if (node.type === "inlineMath" || node.type === "blockMath")
      return ` ${node.attrs?.latex ?? ""} `;
    return `${(node.content ?? []).map(text).join(node.type === "paragraph" ? "" : " ")} `;
  }
  return value.content
    .map(text)
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** The stored pathname behind an uploaded image's URL; null for other images. */
export function internalAttachmentPathname(src: string): string | null {
  if (!src.startsWith("/") || src.startsWith("//")) return null;
  try {
    const url = new URL(src, "http://localhost");
    if (url.pathname !== "/api/attachments/blob") return null;
    return url.searchParams.get("pathname")?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * The addresses of a document's images, in reading order.
 *
 * @example documentImageSources(card.back); // ["/api/attachments/blob?…"]
 */
export function documentImageSources(value: RichTextDocument): string[] {
  return documentNodes(value).flatMap((node) =>
    node.type === "image" && node.attrs?.src ? [node.attrs.src] : [],
  );
}

/**
 * The stored pathnames behind those of the images that were uploaded.
 *
 * @example internalAttachmentPathnames(documentImageSources(note.content));
 */
export function internalAttachmentPathnames(sources: string[]): string[] {
  return sources.flatMap((src) => internalAttachmentPathname(src) ?? []);
}

type InlinePreviewSegment =
  | { kind: "text"; text: string }
  | { kind: "math"; latex: string };

/** Merges each run of text between formulas into one segment, lazily. */
function* inlineSegments(
  value: RichTextDocument,
): Generator<InlinePreviewSegment> {
  let text = "";
  for (const part of documentInlineParts(value)) {
    if (typeof part === "string") text += part;
    else if (part.latex.trim()) {
      yield { kind: "text", text: `${text} ` };
      yield { kind: "math", latex: part.latex };
      text = " ";
    } else text += " ";
  }
  yield { kind: "text", text };
}

/**
 * One line of a document for previews: text with whitespace collapsed and
 * formulas kept as LaTeX, read like `documentText`. Stops once `maxLength`
 * characters are used, counting a formula by its LaTeX; a formula that would
 * overflow is left out whole, never split.
 *
 * @example
 * documentInlinePreview(doc, 160).segments; // [{ kind: "text", text: "Area " }, { kind: "math", latex: "\\pi r^2" }]
 */
export function documentInlinePreview(
  value: RichTextDocument,
  maxLength: number,
) {
  const segments: InlinePreviewSegment[] = [];
  const finish = (truncated: boolean) => {
    const last = segments.at(-1);
    if (last?.kind === "text") {
      last.text = last.text.trimEnd();
      if (!last.text) segments.pop();
    }
    return { segments, truncated };
  };
  let room = maxLength;
  for (const segment of inlineSegments(value)) {
    if (segment.kind === "math") {
      if (segment.latex.length > room) return finish(true);
      segments.push(segment);
      room -= segment.latex.length;
      continue;
    }
    const collapsed = segment.text.replaceAll(/\s+/g, " ");
    const text = segments.length ? collapsed : collapsed.trimStart();
    if (!text) continue;
    if (text.trim().length > room) {
      const cut = text.slice(0, room).trimEnd();
      if (cut) segments.push({ kind: "text", text: cut });
      return finish(true);
    }
    segments.push({ kind: "text", text });
    room -= text.trim().length;
  }
  return finish(false);
}
