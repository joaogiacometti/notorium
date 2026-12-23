"use client";

import { createDocument } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { type ReactNode, useEffect } from "react";
import { renderCodeBlockHeader } from "@/components/shared/code-block-header";
import { StatusImage } from "@/components/shared/tiptap-status-image";
import type { RichTextDocument } from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { trimDisplayParagraphs } from "@/lib/editor/trim-display-paragraphs";
import { cn } from "@/lib/utils";

interface TiptapRendererProps {
  content: RichTextDocument;
  className?: string;
  /** Shown until the editor exists; it is created after the first render. */
  fallback?: ReactNode;
  /**
   * Turn off where the text is the face of another control, such as an answer
   * button: a copy button there could not be pressed.
   */
  codeBlockHeaders?: boolean;
}

export function TiptapRenderer({
  content,
  className,
  fallback,
  codeBlockHeaders = true,
}: Readonly<TiptapRendererProps>) {
  const editor = useEditor({
    // The trailing empty paragraph only gives editors a place to type
    // after a list or code block; read-only, it renders as a blank gap.
    extensions: buildDocumentExtensions({
      image: StatusImage,
      codeBlockHeader: codeBlockHeaders ? renderCodeBlockHeader : undefined,
    }),
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap-renderer-content",
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const document = createDocument(content, editor.schema);
    editor.commands.setContent(trimDisplayParagraphs(document.toJSON()), {
      emitUpdate: false,
    });
  }, [editor, content]);

  if (!editor && fallback !== undefined) return fallback;

  return (
    <div className={cn("tiptap-content", className)}>
      <EditorContent editor={editor} />
    </div>
  );
}
