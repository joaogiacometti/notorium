"use client";

import { lazy, Suspense } from "react";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";

function loadTiptapRenderer() {
  return import("@/components/shared/tiptap-renderer");
}

const TiptapRenderer = lazy(() =>
  loadTiptapRenderer().then((module) => ({ default: module.TiptapRenderer })),
);

/**
 * Start downloading the rich-text renderer ahead of the first finished reply.
 *
 * @example
 * useEffect(preloadAssistantRichReply, []);
 */
export function preloadAssistantRichReply(): void {
  void loadTiptapRenderer();
}

interface AssistantPlainReplyProps {
  text: string;
}

interface AssistantRichReplyProps extends AssistantPlainReplyProps {
  /** See `TiptapRenderer`: off where the reply is the face of a control. */
  codeBlockHeaders?: boolean;
}

/**
 * A finished assistant reply rendered as rich text. The plain text stays on
 * screen while the renderer chunk loads and its editor initializes, so the
 * reply never blanks out between the end of the stream and the rich render.
 *
 * @example
 * <AssistantRichReply text="Use $E = mc^2$." />
 */
export function AssistantRichReply({
  text,
  codeBlockHeaders,
}: Readonly<AssistantRichReplyProps>) {
  const plainReply = <AssistantPlainReply text={text} />;

  return (
    <Suspense fallback={plainReply}>
      <TiptapRenderer
        content={modelMarkdownToDocument(text)}
        fallback={plainReply}
        codeBlockHeaders={codeBlockHeaders}
      />
    </Suspense>
  );
}

/**
 * Reply text as typed, used while streaming and as the rich render fallback.
 *
 * @example
 * <AssistantPlainReply text="Hello" />
 */
export function AssistantPlainReply({
  text,
}: Readonly<AssistantPlainReplyProps>) {
  return <p className="whitespace-pre-wrap">{text}</p>;
}
