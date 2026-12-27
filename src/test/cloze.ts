import { clozesFromSyntax } from "@/lib/editor/cloze";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentFromMarkdown } from "@/lib/editor/document-markdown";
import { richTextDocumentSchema } from "@/lib/editor/document-schema";

/**
 * A cloze card's text, with its blanks in braces.
 *
 * @example clozeDocument("{{Paris}} is in {{France}}.");
 */
export function clozeDocument(markdown: string): RichTextDocument {
  const document = documentFromMarkdown(markdown);
  return richTextDocumentSchema.parse({
    ...document,
    content: clozesFromSyntax(document.content),
  });
}
