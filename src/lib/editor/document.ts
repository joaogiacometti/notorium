import type { JSONContent } from "@tiptap/core";

export interface RichTextDocument {
  version: 1;
  type: "doc";
  content: JSONContent[];
}

export function emptyDocument(): RichTextDocument {
  return { version: 1, type: "doc", content: [{ type: "paragraph" }] };
}

/** Convert native editor JSON; transient editor document attributes are excluded. */
export function documentFromJSON(value: JSONContent): RichTextDocument {
  // ProseMirror attributes may have null prototypes. Server Actions require
  // ordinary JSON objects, so materialize the JSON representation at this edge.
  const content: JSONContent[] = JSON.parse(
    JSON.stringify(value.content ?? [{ type: "paragraph" }]),
  );
  return { version: 1, type: "doc", content };
}

export function documentNodes(value: RichTextDocument): JSONContent[] {
  const result: JSONContent[] = [];
  const visit = (node: JSONContent) => {
    result.push(node);
    node.content?.forEach(visit);
  };
  value.content.forEach(visit);
  return result;
}

type DocumentInlinePart = string | { latex: string };

const BLOCK_NODE_TYPES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "tableCell",
  "tableHeader",
  "codeBlock",
]);

/**
 * A document's reading order as text runs and formulas: note links read as
 * their label, breaks and block ends as a space, images not at all. Lazy, so
 * previews can stop as soon as they have enough.
 */
export function* documentInlineParts(
  value: RichTextDocument,
): Generator<DocumentInlinePart> {
  function* walk(node: JSONContent): Generator<DocumentInlinePart> {
    if (node.type === "text") yield node.text ?? "";
    else if (node.type === "inlineMath" || node.type === "blockMath")
      yield { latex: node.attrs?.latex ?? "" };
    else if (node.type === "noteLink") yield node.attrs?.label ?? "";
    else if (node.type === "hardBreak") yield " ";
    else {
      for (const child of node.content ?? []) yield* walk(child);
      if (BLOCK_NODE_TYPES.has(node.type ?? "")) yield " ";
    }
  }
  for (const node of value.content) yield* walk(node);
}

export function documentText(value: RichTextDocument): string {
  return Array.from(documentInlineParts(value), (part) =>
    typeof part === "string" ? part : ` ${part.latex} `,
  )
    .join("")
    .replaceAll(/\s+/g, " ")
    .trim();
}

/** Count authored characters without markup overhead or whitespace collapsing. */
export function documentCharacterCount(value: RichTextDocument): number {
  return documentNodes(value).reduce(
    (count, node) =>
      count +
      (
        node.text ??
        (node.type === "noteLink"
          ? node.attrs?.label
          : node.type === "inlineMath" || node.type === "blockMath"
            ? node.attrs?.latex
            : "") ??
        ""
      ).length,
    0,
  );
}

export function documentHasContent(value: RichTextDocument): boolean {
  return (
    documentText(value).length > 0 ||
    documentNodes(value).some((node) => node.type === "image")
  );
}
