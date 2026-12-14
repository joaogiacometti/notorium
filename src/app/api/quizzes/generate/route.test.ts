import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ErrorCode } from "@/lib/server/server-action-errors";

const getOptionalSessionMock = vi.fn();
const generateQuizForUserMock = vi.fn();
const revalidateAppShellMock = vi.fn();
const afterMock = vi.fn();

vi.mock("next/server", () => ({ after: afterMock }));

vi.mock("@/lib/auth/auth", () => ({
  getOptionalSession: getOptionalSessionMock,
}));

vi.mock("@/features/quizzes/generation-mutations", () => ({
  generateQuizForUser: generateQuizForUserMock,
}));

vi.mock("@/lib/server/revalidate-views", () => ({
  revalidateAppShell: revalidateAppShellMock,
}));

const validBody = {
  folderId: "folder-1",
  noteIds: ["note-1"],
  pdfs: [{ id: "pdf-1", text: "Mitochondria make ATP." }],
  length: "short",
};

async function postGenerate(body: unknown): Promise<Response> {
  const { POST } = await import("./route");
  return POST(
    new Request("http://localhost/api/quizzes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("POST /api/quizzes/generate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getOptionalSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    generateQuizForUserMock.mockResolvedValue({
      success: true,
      quizId: "quiz-1",
      folderId: "folder-1",
    });
  });

  it("rejects requests without an approved session", async () => {
    getOptionalSessionMock.mockResolvedValueOnce(null);

    const response = await postGenerate(validBody);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      errorCode: "auth.forbidden",
    });
    expect(generateQuizForUserMock).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON and invalid requests", async () => {
    const malformed = await postGenerate("{not json");
    const noMaterial = await postGenerate({
      ...validBody,
      noteIds: [],
      pdfs: [],
    });

    expect(malformed.status).toBe(400);
    expect(noMaterial.status).toBe(400);
    expect(await noMaterial.json()).toMatchObject({
      success: false,
      errorCode: "quizzes.invalidData",
    });
    expect(generateQuizForUserMock).not.toHaveBeenCalled();
  });

  it("generates for the session user, keeps the function alive, and refreshes the app shell", async () => {
    const response = await postGenerate(validBody);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      quizId: "quiz-1",
      folderId: "folder-1",
    });
    // A request from before the format picker gets the model-picked format.
    expect(generateQuizForUserMock).toHaveBeenCalledWith("user-1", {
      ...validBody,
      format: "auto",
    });
    expect(afterMock).toHaveBeenCalledWith(expect.any(Promise));
    expect(revalidateAppShellMock).toHaveBeenCalledOnce();
  });

  it.each<[ErrorCode, number]>([
    ["limits.quizGenerationsPerDay", 429],
    ["folders.notFound", 404],
    ["quizzes.materialEmpty", 422],
    ["quizzes.materialChanged", 422],
    ["quizzes.materialTooLarge", 422],
    ["quizzes.generationFailed", 500],
  ])(
    "answers %s with %i without refreshing the app shell",
    async (errorCode, status) => {
      generateQuizForUserMock.mockResolvedValueOnce({
        success: false,
        errorCode,
      });

      const response = await postGenerate(validBody);

      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({
        success: false,
        errorCode,
      });
      expect(revalidateAppShellMock).not.toHaveBeenCalled();
    },
  );

  it("hides a thrown generation behind a generic 500", async () => {
    generateQuizForUserMock.mockRejectedValueOnce(
      new Error("provider secret detail"),
    );

    const response = await postGenerate(validBody);
    const body = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(body)).toMatchObject({
      success: false,
      errorCode: "common.generic",
    });
    expect(body).not.toContain("provider secret detail");
    expect(revalidateAppShellMock).not.toHaveBeenCalled();
  });
});
