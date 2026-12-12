"use client";

import type { UseChatHelpers } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";
import type { FlashcardProposalOutcome } from "@/features/assistant/flashcard-proposal-contract";
import type { AssistantUIMessage } from "@/features/assistant/types";
import { isAssistantReplyInFlight } from "@/features/assistant/utils";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { folderPathSegments } from "@/features/folders/paths";

/** One proposal's cards under review in chat, as the user left them. */
interface FlashcardProposalReview {
  /** Edit changes one card; the folder picker moves them all. */
  drafts: FlashcardFormValues[];
  leftOut: ReadonlySet<number>;
  /**
   * "open" until decided. "skipped" once a message was sent without a
   * decision: the model is told the cards were not created, and the user can
   * still create them.
   */
  status: "open" | "skipped" | "created" | "dismissed";
}

type ReviewChange = Partial<
  Pick<FlashcardProposalReview, "drafts" | "leftOut">
>;

/** Per-proposal state and decisions for the cards the assistant proposed. */
export interface FlashcardProposalControls {
  get: (toolCallId: string) => FlashcardProposalReview | undefined;
  update: (
    toolCallId: string,
    change: (review: FlashcardProposalReview) => ReviewChange,
  ) => void;
  /** Record the decision for the model: kept cards created, or all dismissed. */
  finish: (toolCallId: string, created: boolean) => Promise<void>;
  /** Run a create; a send waits for it, so the model hears what was saved. */
  saving: <T>(work: Promise<T>) => Promise<T>;
  /** Mark undecided proposals skipped; awaited before the next send. */
  skipOpen: () => Promise<void>;
  reset: () => void;
}

/**
 * Proposed cards outlive the chat panel, which unmounts when minimized, so
 * the cards under review, as edited, live with the conversation. Each
 * proposal arrives as Markdown and becomes rich-text drafts once its reply
 * ends, in the folder path it names; the review shows an existing folder when
 * one matches, and otherwise the path is created with the cards. What the user did with every card
 * is recorded on the tool call, so the model sees it with the next turn.
 *
 * @example
 * const proposals = useFlashcardProposals(chat);
 * await proposals.skipOpen();
 */
export function useFlashcardProposals(
  chat: UseChatHelpers<AssistantUIMessage>,
): FlashcardProposalControls {
  const [reviews, setReviews] = useState<
    Record<string, FlashcardProposalReview>
  >({});
  // Event handlers read decisions made before the next render.
  const current = useRef(reviews);
  const handled = useRef(new Set<string>());
  const inFlight = useRef(new Set<Promise<unknown>>());
  const generation = useRef(0);

  function replace(
    next: (
      reviews: Record<string, FlashcardProposalReview>,
    ) => Record<string, FlashcardProposalReview>,
  ) {
    current.current = next(current.current);
    setReviews(current.current);
  }

  function set(toolCallId: string, review: FlashcardProposalReview) {
    replace((all) => ({ ...all, [toolCallId]: review }));
  }

  async function record(
    toolCallId: string,
    outcomes: FlashcardProposalOutcome[],
  ) {
    await chat.addToolOutput({
      tool: "proposeFlashcards",
      toolCallId,
      output: { outcomes },
    });
  }

  async function fail(toolCallId: string, errorText: string) {
    await chat.addToolOutput({
      tool: "proposeFlashcards",
      toolCallId,
      state: "output-error",
      errorText,
    });
  }

  async function prepare(toolCallId: string, input: unknown) {
    const requestGeneration = generation.current;
    // The contract and form values parse Markdown with the editor schema, so
    // they load with the first proposal instead of with the app shell.
    const [
      { flashcardProposalInputSchema },
      { modelMarkdownToDocument },
      { getCreateFlashcardFormValues },
    ] = await Promise.all([
      import("@/features/assistant/flashcard-proposal-contract"),
      import("@/lib/ai/model-markdown"),
      import("@/components/flashcards/dialogs/use-create-flashcard-form"),
    ]);
    if (requestGeneration !== generation.current) return;
    const parsed = flashcardProposalInputSchema.safeParse(input);
    if (!parsed.success) {
      await fail(toolCallId, "Expected valid flashcards");
      return;
    }
    const newFolderPath = folderPathSegments(parsed.data.folder).join("::");
    set(toolCallId, {
      drafts: parsed.data.cards.map((card) =>
        getCreateFlashcardFormValues(null, {
          front: modelMarkdownToDocument(card.front),
          back: modelMarkdownToDocument(card.back),
          newFolderPath,
        }),
      ),
      leftOut: new Set(),
      status: "open",
    });
  }

  useEffect(() => {
    if (isAssistantReplyInFlight(chat.status)) return;
    for (const message of chat.messages)
      for (const part of message.parts) {
        if (
          part.type !== "tool-proposeFlashcards" ||
          part.state !== "input-available" ||
          handled.current.has(part.toolCallId)
        )
          continue;
        handled.current.add(part.toolCallId);
        void prepare(part.toolCallId, part.input).catch(() =>
          fail(part.toolCallId, "These flashcards could not be prepared"),
        );
      }
  });

  return {
    get: (toolCallId) => reviews[toolCallId],
    update: (toolCallId, change) =>
      replace((all) => {
        const review = all[toolCallId];
        return review
          ? { ...all, [toolCallId]: { ...review, ...change(review) } }
          : all;
      }),
    finish: async (toolCallId, created) => {
      const review = current.current[toolCallId];
      if (!review) return;
      set(toolCallId, { ...review, status: created ? "created" : "dismissed" });
      await record(
        toolCallId,
        review.drafts.map((_, index) =>
          created && !review.leftOut.has(index) ? "created" : "dismissed",
        ),
      );
    },
    saving: async (work) => {
      inFlight.current.add(work);
      try {
        return await work;
      } finally {
        inFlight.current.delete(work);
      }
    },
    skipOpen: async () => {
      await Promise.allSettled(inFlight.current);
      const open = Object.entries(current.current).filter(
        ([, review]) => review.status === "open",
      );
      for (const [toolCallId, review] of open) {
        set(toolCallId, { ...review, status: "skipped" });
        await record(
          toolCallId,
          review.drafts.map(() => "skipped"),
        );
      }
    },
    reset: () => {
      generation.current += 1;
      handled.current.clear();
      replace(() => ({}));
    },
  };
}
