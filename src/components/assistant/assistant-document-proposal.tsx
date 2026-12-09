"use client";

import type { AssistantUIMessage } from "@/features/assistant/types";
import { isShownProposal } from "@/features/assistant/utils";

export type DocumentProposalPart = Extract<
  AssistantUIMessage["parts"][number],
  { type: "tool-proposeNoteEdits" }
>;

/** Keep only the resolved outcome in chat; document differences belong in the workspace.
 * @example <AssistantDocumentProposal proposal={part} />
 */
export function AssistantDocumentProposal({
  proposal,
}: Readonly<{ proposal: DocumentProposalPart }>) {
  if (
    proposal.state !== "output-available" &&
    proposal.state !== "output-error"
  )
    return null;
  const labels = {
    accepted: "Changes accepted in the document.",
    discarded: "Changes discarded.",
    skipped: "Changes skipped.",
    stale: "The document changed. Ask again for a fresh proposal.",
  };
  return (
    <p className="text-xs text-muted-foreground">
      {proposal.state === "output-available"
        ? labels[proposal.output.outcome]
        : "These changes could not be prepared. Ask again to retry."}
    </p>
  );
}

/** Defer failures until the reply finishes, allowing the model to correct them.
 * @example readDocumentProposalParts(message, replyInFlight).map(...);
 */
export function readDocumentProposalParts(
  message: AssistantUIMessage,
  replyInFlight = false,
): DocumentProposalPart[] {
  return message.parts.filter(
    (part, index): part is DocumentProposalPart =>
      part.type === "tool-proposeNoteEdits" &&
      part.state !== "input-streaming" &&
      isShownProposal(message, part, index, replyInFlight),
  );
}
