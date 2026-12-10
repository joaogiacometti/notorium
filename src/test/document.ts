import { createRequire } from "node:module";
import { generateJSON } from "@tiptap/core";
import {
  documentFromJSON,
  documentHasContent,
  type RichTextDocument,
} from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { documentToHtml } from "@/lib/editor/document-html";

function withDom<T>(run: () => T): T {
  if (typeof window !== "undefined") return run();
  const { JSDOM } = createRequire(`${process.cwd()}/package.json`)(
    "jsdom",
  ) as typeof import("jsdom");
  const dom = new JSDOM("<!doctype html>");
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
  });
  try {
    return run();
  } finally {
    Object.assign(globalThis, previous);
    dom.window.close();
  }
}

/** Legacy-looking fixtures enter tests through the same editor import boundary. */
export function testDocument(
  html: string | RichTextDocument,
): RichTextDocument {
  if (typeof html !== "string") return html;
  return withDom(() =>
    documentFromJSON(generateJSON(html, buildDocumentExtensions())),
  );
}

export function testDocumentHtml(value: RichTextDocument): string {
  return documentHasContent(value) ? withDom(() => documentToHtml(value)) : "";
}
