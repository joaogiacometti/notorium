import type { UIMessageChunk } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  FlashcardTriageResult,
  TriageCard,
} from "@/features/flashcard-triage/contract";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import {
  fetchFlashcardTriage,
  fetchTriageDrafts,
} from "@/lib/read-api/flashcard-triage";
import { getActionErrorMessage } from "@/lib/server/server-action-errors";
import { testDocument } from "@/test/document";

const result: FlashcardTriageResult = {
  suggestions: [
    {
      kind: "archive",
      card: {
        id: "card-1",
        frontText: "Slide 12 title?",
        backText: "Layered model",
        folderId: "folder-1",
        folderPath: "Networks",
        lapseCount: 0,
        speakFront: false,
        updatedAt: "2026-04-20T10:00:00.000Z",
      },
      reason: "Slide wording, not a concept.",
    },
  ],
};

/** Serves the AI SDK UI message stream protocol without a network request. */
class FakeTriageApi {
  readonly requests: Array<{ url: string; init: RequestInit }> = [];

  constructor(
    private readonly reply:
      | { chunks: UIMessageChunk[] }
      | { status: number; errorCode: string },
  ) {}

  install() {
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      this.requests.push({ url, init });
      if ("status" in this.reply) {
        return Response.json(
          { success: false, errorCode: this.reply.errorCode },
          { status: this.reply.status },
        );
      }
      return new Response(
        `${this.reply.chunks
          .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
          .join("")}data: [DONE]\n\n`,
        {
          headers: {
            "Content-Type": "text/event-stream",
            "x-vercel-ai-ui-message-stream": "v1",
          },
        },
      );
    });
    return this;
  }
}

function reportChunks(
  output: unknown,
  toolName = "reportTriage",
): UIMessageChunk[] {
  return [
    { type: "start", messageId: "reply" },
    {
      type: "tool-input-available",
      toolCallId: "call-1",
      toolName,
      input: {},
    },
    { type: "tool-output-available", toolCallId: "call-1", output },
    { type: "finish", finishReason: "tool-calls" },
  ];
}

describe("fetchFlashcardTriage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the card ids and reads the report tool's output", async () => {
    const api = new FakeTriageApi({ chunks: reportChunks(result) }).install();

    expect(await fetchFlashcardTriage(["card-1"])).toEqual(result);
    expect(api.requests[0]?.url).toBe("/api/assistant/chat");
    expect(JSON.parse(String(api.requests[0]?.init.body))).toEqual({
      intent: "triage-flashcards",
      cardIds: ["card-1"],
    });
  });

  it("surfaces a refused request's error code", async () => {
    new FakeTriageApi({
      status: 409,
      errorCode: "flashcards.triage.nothingToTriage",
    }).install();

    const error = await fetchFlashcardTriage(["card-1"]).catch(
      (caught: unknown) => caught,
    );

    expect(readAssistantErrorMessage(error as Error)).toBe(
      getActionErrorMessage("flashcards.triage.nothingToTriage"),
    );
  });

  it("fails when the stream ends without a report", async () => {
    new FakeTriageApi({
      chunks: [
        { type: "start", messageId: "reply" },
        { type: "finish", finishReason: "length" },
      ],
    }).install();

    const error = await fetchFlashcardTriage(["card-1"]).catch(
      (caught: unknown) => caught,
    );

    expect(readAssistantErrorMessage(error as Error)).toBe(
      getActionErrorMessage("flashcards.triage.unavailable"),
    );
  });
});

function card(id: string): TriageCard {
  return {
    id,
    frontText: `Front ${id}`,
    backText: `Back ${id}`,
    folderId: "folder-1",
    folderPath: "Networks",
    lapseCount: 0,
    speakFront: false,
    updatedAt: "2026-04-20T10:00:00.000Z",
  };
}

describe("fetchTriageDrafts", () => {
  afterEach(() => vi.unstubAllGlobals());

  const draft = {
    front: testDocument("What does DNS resolve?"),
    back: testDocument("Names to IP addresses."),
  };

  it("asks for a merge's drafts by card id and reads the draft tool's output", async () => {
    const api = new FakeTriageApi({
      chunks: reportChunks({ drafts: [draft] }, "draftCards"),
    }).install();

    const drafts = await fetchTriageDrafts({
      kind: "merge",
      keep: card("a"),
      duplicates: [card("b")],
      reason: "Same question.",
    });

    expect(drafts).toEqual([draft]);
    expect(JSON.parse(String(api.requests[0]?.init.body))).toEqual({
      intent: "draft-triage-fix",
      suggestion: {
        kind: "merge",
        cardIds: ["a", "b"],
        reason: "Same question.",
      },
    });
  });

  it("fails when no card was drafted", async () => {
    new FakeTriageApi({
      chunks: reportChunks({ drafts: [] }, "draftCards"),
    }).install();

    const error = await fetchTriageDrafts({
      kind: "rewrite",
      card: card("a"),
      concept: "DNS caching",
      reason: "Exam exercise.",
    }).catch((caught: unknown) => caught);

    expect(readAssistantErrorMessage(error as Error)).toBe(
      getActionErrorMessage("flashcards.triage.draftUnavailable"),
    );
  });
});
