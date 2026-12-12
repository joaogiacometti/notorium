import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TriageCard } from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { FakeDailyRateLimiter } from "@/test/fake-daily-rate-limiter";
import {
  createFakeToolCallModel,
  readStreamedChunks,
} from "@/test/fake-streaming-model";

const getAiModelMock = vi.fn();
const limiter = vi.hoisted(() => ({
  current: null as FakeDailyRateLimiter | null,
}));
const batchStore = vi.hoisted(() => ({
  current: null as FlashcardTriageBatch | null,
}));
const cardStore = vi.hoisted(() => ({
  current: [] as TriageCard[],
}));

vi.mock("@/lib/ai/provider", () => ({ getAiModel: getAiModelMock }));
vi.mock("@/lib/ai/config", () => ({
  resolveAiSettings: () => ({
    model: "test/model",
    apiKey: "test-key",
    reasoningEffort: "none",
  }),
}));
vi.mock("@/lib/rate-limit/user-rate-limit", () => ({
  consumeUserDailyRateLimit: (
    options: Parameters<FakeDailyRateLimiter["consume"]>[0],
  ) => limiter.current?.consume(options),
}));
vi.mock("@/features/flashcard-triage/queries", () => ({
  getFlashcardTriageBatchForUser: async () => batchStore.current,
  getTriageCardsForUser: async (_userId: string, ids: string[]) =>
    cardStore.current.filter((card) => ids.includes(card.id)),
}));

const dnsCard = {
  id: "card-dns",
  frontText: "What does DNS resolve?",
  backText: "Names to IP addresses.",
  folderId: "folder-networks",
  folderPath: "Networks",
  lapseCount: 0,
  speakFront: false,
  updatedAt: "2026-04-20T10:00:00.000Z",
};
const slideCard = {
  id: "card-slide",
  frontText: "Slide 12 title?",
  backText: "Layered model",
  folderId: "folder-networks",
  folderPath: "Networks",
  lapseCount: 0,
  speakFront: false,
  updatedAt: "2026-04-20T10:00:00.000Z",
};

async function runTriage() {
  const { streamFlashcardTriageForUser } = await import(
    "@/features/flashcard-triage/service"
  );
  return streamFlashcardTriageForUser({
    userId: "user-1",
    request: { cardIds: [dnsCard.id, slideCard.id] },
  });
}

describe("flashcard triage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limiter.current = new FakeDailyRateLimiter();
    batchStore.current = {
      cards: [dnsCard, slideCard],
      candidates: [],
    };
  });

  it("streams the resolved suggestions as the report tool's output", async () => {
    const model = createFakeToolCallModel("reportTriage", {
      suggestions: [
        {
          kind: "archive",
          card: "A2",
          duplicates: [],
          concept: "",
          reason: "Slide wording, not a concept.",
        },
      ],
    });
    getAiModelMock.mockReturnValue(model);

    const result = await runTriage();
    if (!result.success) throw new Error("Expected a triage stream");
    const chunks = readStreamedChunks(await result.response.text());

    expect(chunks).toContainEqual(
      expect.objectContaining({
        type: "tool-output-available",
        output: {
          suggestions: [
            {
              kind: "archive",
              card: slideCard,
              reason: "Slide wording, not a concept.",
            },
          ],
        },
      }),
    );
    const call = model.doStreamCalls[0];
    expect(call.toolChoice).toEqual({ type: "tool", toolName: "reportTriage" });
    // Card text reaches the model only as user material.
    expect(JSON.stringify(call.prompt[0])).not.toContain(dnsCard.frontText);
    expect(JSON.stringify(call.prompt[1])).toContain(dnsCard.frontText);
    expect(limiter.current?.calls[0]).toMatchObject({
      userId: "user-1",
      prefix: "ratelimit:ai:assistant",
    });
  });

  it("thinks a little even where reasoning is otherwise off", async () => {
    getAiModelMock.mockReturnValue(
      createFakeToolCallModel("reportTriage", { suggestions: [] }),
    );

    await runTriage();

    expect(getAiModelMock).toHaveBeenCalledWith(
      expect.objectContaining({ reasoningEffort: "low" }),
    );
  });

  it("answers without the model or the daily budget when nothing is left", async () => {
    batchStore.current = { cards: [], candidates: [] };

    expect(await runTriage()).toMatchObject({
      success: false,
      errorCode: "flashcards.triage.nothingToTriage",
    });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
  });
});

async function runDrafting() {
  const { streamTriageDraftsForUser } = await import(
    "@/features/flashcard-triage/service"
  );
  return streamTriageDraftsForUser({
    userId: "user-1",
    suggestion: {
      kind: "rewrite",
      cardIds: [slideCard.id],
      concept: "What the layered model separates",
      reason: "Slide wording hides a concept.",
    },
  });
}

describe("drafting a triage suggestion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limiter.current = new FakeDailyRateLimiter();
    cardStore.current = [dnsCard, slideCard];
  });

  it("streams the drafted cards as the draft tool's output", async () => {
    const model = createFakeToolCallModel("draftCards", {
      drafts: [
        {
          front: "Why are networks built in **layers**?",
          back: "- Each layer hides the one below",
        },
      ],
    });
    getAiModelMock.mockReturnValue(model);

    const result = await runDrafting();
    if (!result.success) throw new Error("Expected a draft stream");
    const chunks = readStreamedChunks(await result.response.text());

    expect(chunks).toContainEqual(
      expect.objectContaining({
        type: "tool-output-available",
        output: {
          drafts: [
            {
              front: modelMarkdownToDocument(
                "Why are networks built in **layers**?",
              ),
              back: modelMarkdownToDocument("- Each layer hides the one below"),
            },
          ],
        },
      }),
    );
    const call = model.doStreamCalls[0];
    expect(call.toolChoice).toEqual({ type: "tool", toolName: "draftCards" });
    // Only the suggestion's card reaches the model, and only as user material.
    expect(JSON.stringify(call.prompt[0])).not.toContain(slideCard.frontText);
    expect(JSON.stringify(call.prompt[1])).toContain(slideCard.frontText);
    expect(JSON.stringify(call.prompt[1])).toContain(
      "What the layered model separates",
    );
    expect(JSON.stringify(call.prompt)).not.toContain(dnsCard.frontText);
    expect(limiter.current?.calls[0]).toMatchObject({
      userId: "user-1",
      prefix: "ratelimit:ai:assistant",
    });
  });

  it("refuses without the model or the daily budget when a card is gone", async () => {
    cardStore.current = [dnsCard];

    expect(await runDrafting()).toMatchObject({
      success: false,
      errorCode: "flashcards.triage.cardsChanged",
    });
    expect(getAiModelMock).not.toHaveBeenCalled();
    expect(limiter.current?.calls).toEqual([]);
  });
});
