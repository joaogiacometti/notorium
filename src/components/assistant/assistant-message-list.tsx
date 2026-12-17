"use client";

import type { ChatStatus } from "ai";
import { useEffect, useRef } from "react";
import { AssistantAnswerChoices } from "@/components/assistant/assistant-answer-choices";
import {
  AssistantDocumentProposal,
  readDocumentProposalParts,
} from "@/components/assistant/assistant-document-proposal";
import { AssistantFlashcardProposal } from "@/components/assistant/assistant-flashcard-proposal";
import { AssistantLibraryResults } from "@/components/assistant/assistant-library-results";
import {
  AssistantPlainReply,
  AssistantRichReply,
  preloadAssistantRichReply,
} from "@/components/assistant/assistant-rich-reply";
import type { FlashcardProposalControls } from "@/components/assistant/use-flashcard-proposals";
import { NotoMark } from "@/components/shared/noto";
import {
  ASSISTANT_READ_TOOLS,
  type AssistantUIMessage,
} from "@/features/assistant/types";
import {
  isAssistantReplyInFlight,
  readFlashcardProposalParts,
  readLibrarySearchParts,
} from "@/features/assistant/utils";
import { splitDollarMath } from "@/lib/math/dollar-math";
import { cn } from "@/lib/utils";

interface AssistantMessageListProps {
  messages: AssistantUIMessage[];
  status: ChatStatus;
  proposals: FlashcardProposalControls;
  onOpenLibraryHit?: () => void;
  onAnswer?: (text: string) => Promise<boolean>;
}

export function AssistantMessageList({
  messages,
  status,
  proposals,
  onOpenLibraryHit,
  onAnswer,
}: Readonly<AssistantMessageListProps>) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastMessage = messages.at(-1);
  const busy = isAssistantReplyInFlight(status);
  // The reply exists before its first token arrives, and a finished search is
  // followed by another model step; until text streams in, show a thinking
  // indicator rather than a stalled chat.
  const awaitingFirstToken =
    status === "submitted" ||
    (status === "streaming" &&
      lastMessage?.role === "assistant" &&
      (!hasVisibleContent(lastMessage, busy) || awaitsNextStep(lastMessage)));

  // Runs after every render: each streamed chunk re-renders the list, and the
  // view should follow the reply as it grows.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  });

  useEffect(preloadAssistantRichReply, []);

  if (messages.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-2 overflow-y-auto px-6 py-4 text-center text-sm text-muted-foreground">
        <NotoMark className="size-16 shrink-0" />
        <h3 className="text-lg font-bold tracking-tight text-foreground">
          What’s on your mind?
        </h3>
        <p className="max-w-60">
          Ask for a hint, talk through a tricky idea, or try a practice
          question.
        </p>
        <p className="text-xs">Type /bypass to skip learning support.</p>
      </div>
    );
  }

  return (
    <div
      className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
      aria-live="polite"
    >
      {messages
        .filter((message) =>
          hasVisibleContent(message, busy && message === lastMessage),
        )
        .map((message) => (
          <div key={message.id} className="space-y-2">
            {readMessageText(message) === "" ? null : (
              <AssistantMessageBubble
                message={message}
                streaming={status === "streaming" && message === lastMessage}
              />
            )}
            {readLibrarySearchParts(message).map((search) => (
              <AssistantLibraryResults
                key={search.toolCallId}
                search={search}
                onOpenHit={onOpenLibraryHit}
              />
            ))}
            {message.parts.flatMap((part) =>
              part.type === "tool-showAnswerChoices" &&
              part.state === "output-available"
                ? [
                    <AssistantAnswerChoices
                      key={part.toolCallId}
                      question={part.output.question}
                      options={part.output.options}
                      disabled={busy || message !== lastMessage || !onAnswer}
                      onAnswer={onAnswer}
                    />,
                  ]
                : [],
            )}
            {readDocumentProposalParts(
              message,
              busy && message === lastMessage,
            ).map((proposal) => (
              <AssistantDocumentProposal
                key={proposal.toolCallId}
                proposal={proposal}
              />
            ))}
            {readFlashcardProposalParts(
              message,
              busy && message === lastMessage,
            ).map((proposal) => (
              <AssistantFlashcardProposal
                key={proposal.toolCallId}
                proposal={proposal}
                busy={busy}
                proposals={proposals}
              />
            ))}
          </div>
        ))}
      {awaitingFirstToken ? (
        <div role="status" className="flex items-center gap-1.5 py-2">
          <span className="sr-only">Thinking</span>
          <span
            aria-hidden="true"
            className="loading-dot size-1.5 rounded-full bg-muted-foreground/70"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: "150ms" }}
            className="loading-dot size-1.5 rounded-full bg-muted-foreground/70"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: "300ms" }}
            className="loading-dot size-1.5 rounded-full bg-muted-foreground/70"
          />
        </div>
      ) : null}
      <div ref={endRef} />
    </div>
  );
}

function AssistantMessageBubble({
  message,
  streaming,
}: Readonly<{ message: AssistantUIMessage; streaming: boolean }>) {
  const fromUser = message.role === "user";
  const text = readMessageText(message);
  const userHasMath =
    fromUser && splitDollarMath(text).some((part) => part.kind === "math");

  return (
    <div
      className={cn(
        "max-w-[85%] rounded-lg px-3 py-2 text-sm",
        fromUser
          ? "ml-auto bg-muted text-foreground whitespace-pre-wrap"
          : "bg-muted/50",
      )}
    >
      {(fromUser && !userHasMath) || streaming ? (
        <AssistantPlainReply text={text} />
      ) : (
        // Rendered as rich text only once complete: half-streamed LaTeX or
        // code fences would flash as broken markup on every chunk.
        <AssistantRichReply text={text} />
      )}
    </div>
  );
}

const READ_TOOL_PART_TYPES = new Set<string>(
  ASSISTANT_READ_TOOLS.map((name) => `tool-${name}`),
);

// A server-run tool finished (or a new step began) and no text followed yet.
function awaitsNextStep(message: AssistantUIMessage): boolean {
  const last = message.parts.at(-1);
  if (!last) return true;
  if (last.type === "step-start") return true;
  if (last.type === "text") return last.text.trim() === "";
  return (
    READ_TOOL_PART_TYPES.has(last.type) &&
    "state" in last &&
    last.state === "output-available"
  );
}

// Replies stopped before their first token have nothing to show.
function hasVisibleContent(
  message: AssistantUIMessage,
  replyInFlight = false,
): boolean {
  return (
    readMessageText(message) !== "" ||
    readLibrarySearchParts(message).length > 0 ||
    readDocumentProposalParts(message, replyInFlight).length > 0 ||
    readFlashcardProposalParts(message, replyInFlight).length > 0 ||
    message.parts.some(
      (part) =>
        part.type === "tool-showAnswerChoices" &&
        part.state === "output-available",
    )
  );
}

// A reply that searched first may hold text from both steps; a blank line
// keeps the two from running together. Models may send only whitespace before
// a tool call, which has nothing to show.
function readMessageText(message: AssistantUIMessage): string {
  return message.parts
    .flatMap((part) =>
      part.type === "text" && part.text.trim() ? [part.text] : [],
    )
    .join("\n\n");
}
