import { beforeEach, describe, expect, it, vi } from "vitest";

const getOptionalSessionMock = vi.fn();
const streamAssistantReplyForUserMock = vi.fn();
const streamSelectionExplanationForUserMock = vi.fn();
const streamFlashcardTriageForUserMock = vi.fn();
const streamTriageDraftsForUserMock = vi.fn();

vi.mock("@/lib/auth/auth", () => ({
  getOptionalSession: getOptionalSessionMock,
}));

vi.mock("@/features/assistant/service", () => ({
  streamAssistantReplyForUser: streamAssistantReplyForUserMock,
}));

vi.mock("@/features/assistant/selection-explanation", () => ({
  streamSelectionExplanationForUser: streamSelectionExplanationForUserMock,
}));

vi.mock("@/features/flashcard-triage/service", () => ({
  streamFlashcardTriageForUser: streamFlashcardTriageForUserMock,
  streamTriageDraftsForUser: streamTriageDraftsForUserMock,
}));

const validBody = {
  messages: [
    { id: "m1", role: "user", parts: [{ type: "text", text: "What is ATP?" }] },
  ],
};

function buildRequest(body: string): Request {
  return new Request("http://localhost/api/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

async function postChat(body: unknown): Promise<Response> {
  const { POST } = await import("./route");
  return POST(
    buildRequest(typeof body === "string" ? body : JSON.stringify(body)),
  );
}

describe("POST /api/assistant/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getOptionalSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    streamAssistantReplyForUserMock.mockResolvedValue({
      success: true,
      response: new Response("stream"),
    });
    streamSelectionExplanationForUserMock.mockResolvedValue({
      success: true,
      response: new Response("explanation stream"),
    });
  });

  it("rejects requests without an approved session", async () => {
    getOptionalSessionMock.mockResolvedValueOnce(null);

    const response = await postChat(validBody);

    expect(response.status).toBe(401);
    expect(streamAssistantReplyForUserMock).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON and invalid chats", async () => {
    const malformed = await postChat("{not json");
    const invalid = await postChat({ messages: [] });

    expect(malformed.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      success: false,
      errorCode: "assistant.invalidData",
    });
    expect(streamAssistantReplyForUserMock).not.toHaveBeenCalled();
  });

  it("forwards whether learning support is off", async () => {
    await postChat({ ...validBody, bypassLearning: true });

    expect(streamAssistantReplyForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ bypassLearning: true }),
    );
  });

  it("streams the reply for the session user", async () => {
    const response = await postChat(validBody);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("stream");
    expect(streamAssistantReplyForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        messages: validBody.messages,
      }),
    );
  });

  it("forwards the chat id to the assistant", async () => {
    await postChat({ ...validBody, chatId: "chat-1" });

    expect(streamAssistantReplyForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ chatId: "chat-1" }),
    );
  });

  it("answers 429 when the daily limit is reached", async () => {
    streamAssistantReplyForUserMock.mockResolvedValueOnce({
      success: false,
      errorCode: "limits.aiAssistantPerDay",
    });

    const response = await postChat(validBody);

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      success: false,
      errorCode: "limits.aiAssistantPerDay",
    });
  });

  it("hides unexpected failures behind a generic 500", async () => {
    streamAssistantReplyForUserMock.mockRejectedValueOnce(
      new Error("provider secret detail"),
    );

    const response = await postChat(validBody);
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(body).not.toContain("provider secret detail");
  });

  it("streams an isolated selection lookup for the approved session user", async () => {
    const selection = { text: "ARPU", context: "ARPU increased this quarter." };
    const response = await postChat({ intent: "explain-selection", selection });

    expect(await response.text()).toBe("explanation stream");
    expect(streamSelectionExplanationForUserMock).toHaveBeenCalledWith({
      userId: "user-1",
      selection,
      abortSignal: expect.any(AbortSignal),
    });
    expect(streamAssistantReplyForUserMock).not.toHaveBeenCalled();
  });

  it("requires an approved session for selection lookups", async () => {
    getOptionalSessionMock.mockResolvedValueOnce(null);
    const response = await postChat({
      intent: "explain-selection",
      selection: { text: "ARPU", context: "" },
    });
    expect(response.status).toBe(401);
    expect(streamSelectionExplanationForUserMock).not.toHaveBeenCalled();
  });

  it("rejects oversized selections before spending an AI request", async () => {
    const response = await postChat({
      intent: "explain-selection",
      selection: { text: "x".repeat(4001), context: "" },
    });
    expect(response.status).toBe(400);
    expect(streamSelectionExplanationForUserMock).not.toHaveBeenCalled();
  });

  it("forwards an entire multiline passage without truncating it", async () => {
    const selection = {
      text: "A passage describes how a system works and how its components interact.\nAnother line explains the consequences of changing one of those components.",
      context: "Nearby text",
    };
    const response = await postChat({ intent: "explain-selection", selection });
    expect(response.status).toBe(200);
    expect(streamSelectionExplanationForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ selection }),
    );
  });

  it("rejects lookup requests mixed with chat history instead of falling back to chat", async () => {
    const response = await postChat({
      ...validBody,
      intent: "explain-selection",
      selection: { text: "ARPU", context: "" },
    });
    expect(response.status).toBe(400);
    expect(streamSelectionExplanationForUserMock).not.toHaveBeenCalled();
    expect(streamAssistantReplyForUserMock).not.toHaveBeenCalled();
  });

  it("handles selection lookup limits and provider failures safely", async () => {
    const body = {
      intent: "explain-selection",
      selection: { text: "ARPU", context: "" },
    };
    streamSelectionExplanationForUserMock.mockResolvedValueOnce({
      success: false,
      errorCode: "limits.aiAssistantPerDay",
    });
    expect((await postChat(body)).status).toBe(429);
    streamSelectionExplanationForUserMock.mockRejectedValueOnce(
      new Error("provider secret"),
    );
    const failed = await postChat(body);
    expect(failed.status).toBe(500);
    expect(await failed.text()).not.toContain("provider secret");
  });

  it("streams a flashcard triage for the session user", async () => {
    streamFlashcardTriageForUserMock.mockResolvedValueOnce({
      success: true,
      response: new Response("triage stream"),
    });
    const response = await postChat({
      intent: "triage-flashcards",
      cardIds: ["card-1", "card-2"],
    });

    expect(await response.text()).toBe("triage stream");
    expect(streamFlashcardTriageForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        request: {
          intent: "triage-flashcards",
          cardIds: ["card-1", "card-2"],
        },
      }),
    );
    expect(streamAssistantReplyForUserMock).not.toHaveBeenCalled();
  });

  it("answers triage refusals with their own status", async () => {
    streamFlashcardTriageForUserMock.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.triage.nothingToTriage",
    });
    const body = { intent: "triage-flashcards", cardIds: ["card-1"] };

    const done = await postChat(body);
    const invalid = await postChat({ ...body, cardIds: [] });

    expect(done.status).toBe(409);
    expect(await done.json()).toMatchObject({
      errorCode: "flashcards.triage.nothingToTriage",
    });
    expect(invalid.status).toBe(400);
    expect(streamFlashcardTriageForUserMock).toHaveBeenCalledTimes(1);
  });

  it("streams the drafts for one triage suggestion", async () => {
    streamTriageDraftsForUserMock.mockResolvedValueOnce({
      success: true,
      response: new Response("draft stream"),
    });
    const suggestion = {
      kind: "merge",
      cardIds: ["card-1", "card-2"],
      reason: "Same question.",
    };

    const response = await postChat({ intent: "draft-triage-fix", suggestion });

    expect(await response.text()).toBe("draft stream");
    expect(streamTriageDraftsForUserMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1", suggestion }),
    );
    expect(streamFlashcardTriageForUserMock).not.toHaveBeenCalled();
  });

  it("answers a draft for changed cards as a conflict", async () => {
    streamTriageDraftsForUserMock.mockResolvedValueOnce({
      success: false,
      errorCode: "flashcards.triage.cardsChanged",
    });
    const body = {
      intent: "draft-triage-fix",
      suggestion: {
        kind: "rewrite",
        cardIds: ["card-1"],
        concept: "DNS caching",
        reason: "Exam exercise.",
      },
    };

    const changed = await postChat(body);
    const invalid = await postChat({
      ...body,
      suggestion: { ...body.suggestion, concept: "" },
    });
    const repeated = await postChat({
      ...body,
      suggestion: {
        kind: "merge",
        cardIds: ["card-1", "card-1"],
        reason: "Same question.",
      },
    });

    expect(changed.status).toBe(409);
    expect(invalid.status).toBe(400);
    expect(repeated.status).toBe(400);
    expect(streamTriageDraftsForUserMock).toHaveBeenCalledTimes(1);
  });
});
