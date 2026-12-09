import type { UIMessageChunk } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FlashcardTriageResult } from "@/features/flashcard-triage/contract";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { fetchFlashcardTriage } from "@/lib/read-api/flashcard-triage";
import { t } from "@/lib/server/server-action-errors";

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

function reportChunks(output: unknown): UIMessageChunk[] {
  return [
    { type: "start", messageId: "reply" },
    {
      type: "tool-input-available",
      toolCallId: "call-1",
      toolName: "reportTriage",
      input: { suggestions: [] },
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
      t("flashcards.triage.nothingToTriage"),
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
      t("flashcards.triage.unavailable"),
    );
  });
});
