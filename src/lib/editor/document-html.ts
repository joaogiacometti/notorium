import { generateHTML } from "@tiptap/core";
import type { RichTextDocument } from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";

/** HTML output for browser clipboard exchange. Requires a DOM. */
export function documentToHtml(value: RichTextDocument): string {
  return generateHTML(value, buildDocumentExtensions());
}
