import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeReadPayload } from "@/lib/read-api/read-payload";

const queries = vi.hoisted(() => ({
  getAccountSettingsForUser: vi.fn(),
  getFlashcardsManagePageForUser: vi.fn(),
  getFlashcardManageSelectionItemsForUser: vi.fn(),
  getFlashcardContentsForUser: vi.fn(),
  getActiveFlashcardVersionsForUser: vi.fn(),
  getFlashcardReviewStateForUser: vi.fn(),
  ensureFsrsSettings: vi.fn(),
  getNoteByIdForUser: vi.fn(),
  getNoteConnectionsForUser: vi.fn(),
  getSearchDataForUser: vi.fn(),
  getAllFoldersWithPathsForUser: vi.fn(),
  getFolderDocumentsForUser: vi.fn(),
  getFolderDeletionSummaryForUser: vi.fn(),
}));

const sessionUser = {
  id: "user-1",
  name: "Ada",
  email: "ada@example.com",
  createdAt: new Date("2024-01-01T00:00:00.000Z"),
  timeZone: "America/Sao_Paulo",
};

vi.mock("@/lib/auth/auth", () => ({
  getOptionalSession: async () => ({ user: sessionUser }),
}));
vi.mock("@/features/account/queries", () => queries);
vi.mock("@/features/flashcards/queries", () => queries);
vi.mock("@/features/flashcard-review/queries", () => queries);
vi.mock("@/features/flashcards/fsrs/settings-mutations", () => queries);
vi.mock("@/features/notes/queries", () => queries);
vi.mock("@/features/search/queries", () => queries);
vi.mock("@/features/folders/queries", () => queries);
vi.mock("@/features/documents/queries", () => queries);

type RouteGet = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

function get(url: string): Request {
  return new Request(`https://app.test${url}`);
}

function params(values: Record<string, string>) {
  return { params: Promise.resolve(values) };
}

async function callRoute(
  modulePath: Promise<{ GET: unknown }>,
  url: string,
  routeParams: Record<string, string> = {},
): Promise<{ status: number; body: unknown }> {
  const { GET } = await modulePath;
  const response = await (GET as RouteGet)(get(url), params(routeParams));
  return {
    status: response.status,
    body: decodeReadPayload(await response.text()),
  };
}

describe("read route handlers", () => {
  beforeEach(() => {
    for (const mock of Object.values(queries)) {
      mock.mockReset().mockResolvedValue([]);
    }
  });

  it("account settings reads for the session user", async () => {
    queries.getAccountSettingsForUser.mockResolvedValue({ name: "Ada" });

    const result = await callRoute(
      import("@/app/api/account/settings/route"),
      "/api/account/settings",
    );

    expect(result).toEqual({ status: 200, body: { name: "Ada" } });
    expect(queries.getAccountSettingsForUser).toHaveBeenCalledWith(sessionUser);
  });

  it("manage page collects repeated folderIds", async () => {
    await callRoute(
      import("@/app/api/flashcards/manage-page/route"),
      "/api/flashcards/manage-page?pageIndex=0&pageSize=25&folderIds=a&folderIds=b",
    );

    expect(queries.getFlashcardsManagePageForUser).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ folderIds: ["a", "b"] }),
    );
  });

  it("manage page passes known filters and rejects unknown ones", async () => {
    const route = import("@/app/api/flashcards/manage-page/route");
    await callRoute(route, "/api/flashcards/manage-page?filter=studyLater");
    await callRoute(route, "/api/flashcards/manage-page?filter=struggling");
    const bad = await callRoute(route, "/api/flashcards/manage-page?filter=x");

    expect(bad.status).toBe(400);
    expect(queries.getFlashcardsManagePageForUser).toHaveBeenCalledTimes(2);
    expect(queries.getFlashcardsManagePageForUser).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ filter: "studyLater" }),
    );
    expect(queries.getFlashcardsManagePageForUser).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({ filter: "struggling" }),
    );
  });

  it("manage ids passes filters for the session user and rejects unknown ones", async () => {
    const route = import("@/app/api/flashcards/manage-ids/route");
    queries.getFlashcardManageSelectionItemsForUser.mockResolvedValue([
      { id: "c1", studyLater: true, archived: false },
    ]);

    const ok = await callRoute(
      route,
      "/api/flashcards/manage-ids?folderId=f1&filter=studyLater&search=cell",
    );
    const bad = await callRoute(
      route,
      "/api/flashcards/manage-ids?filter=invalid",
    );

    expect(ok).toEqual({
      status: 200,
      body: [{ id: "c1", studyLater: true, archived: false }],
    });
    expect(bad.status).toBe(400);
    expect(
      queries.getFlashcardManageSelectionItemsForUser,
    ).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      expect.objectContaining({
        folderId: "f1",
        filter: "studyLater",
        search: "cell",
      }),
    );
  });

  it("flashcard contents collects repeated ids and caps them per request", async () => {
    const route = import("@/app/api/flashcards/contents/route");
    const tooMany = Array.from({ length: 101 }, (_, index) => `ids=c${index}`);
    const bad = await callRoute(
      route,
      `/api/flashcards/contents?${tooMany.join("&")}`,
    );
    const empty = await callRoute(route, "/api/flashcards/contents");
    await callRoute(route, "/api/flashcards/contents?ids=c1&ids=c2");

    expect(bad.status).toBe(400);
    expect(empty.status).toBe(400);
    expect(queries.getFlashcardContentsForUser).toHaveBeenCalledTimes(1);
    expect(queries.getFlashcardContentsForUser).toHaveBeenCalledWith("user-1", [
      "c1",
      "c2",
    ]);
  });

  it("flashcard versions read only the requested ids, capped per request", async () => {
    const route = import("@/app/api/flashcards/versions/route");
    const tooMany = Array.from({ length: 101 }, (_, index) => `ids=c${index}`);
    const bad = await callRoute(
      route,
      `/api/flashcards/versions?${tooMany.join("&")}`,
    );
    await callRoute(route, "/api/flashcards/versions?ids=c1&ids=c2");

    expect(bad.status).toBe(400);
    expect(queries.getActiveFlashcardVersionsForUser).toHaveBeenCalledTimes(1);
    expect(queries.getActiveFlashcardVersionsForUser).toHaveBeenCalledWith(
      "user-1",
      ["c1", "c2"],
    );
  });

  it("review state rejects an out-of-range limit before querying", async () => {
    const route = import("@/app/api/flashcards/review-state/route");
    const bad = await callRoute(
      route,
      "/api/flashcards/review-state?limit=1000000",
    );
    await callRoute(route, "/api/flashcards/review-state?folderId=s1&limit=20");

    expect(bad.status).toBe(400);
    expect(queries.getFlashcardReviewStateForUser).toHaveBeenCalledTimes(1);
    expect(queries.getFlashcardReviewStateForUser).toHaveBeenCalledWith(
      "user-1",
      "America/Sao_Paulo",
      { folderId: "s1", limit: 20 },
    );
  });

  it("note by id answers 404 when missing", async () => {
    queries.getNoteByIdForUser.mockResolvedValue(null);
    const note = await callRoute(
      import("@/app/api/notes/[noteId]/route"),
      "/api/notes/n1",
      { noteId: "n1" },
    );
    expect(note.body).toMatchObject({ errorCode: "notes.notFound" });
    expect(queries.getNoteByIdForUser).toHaveBeenCalledWith("user-1", "n1");
  });

  it("note by id returns the owned note with dates revived", async () => {
    const updatedAt = new Date("2026-10-15T00:00:00.000Z");
    queries.getNoteByIdForUser.mockResolvedValue({ id: "n1", updatedAt });

    const result = await callRoute(
      import("@/app/api/notes/[noteId]/route"),
      "/api/notes/n1",
      { noteId: "n1" },
    );

    expect(result).toEqual({ status: 200, body: { id: "n1", updatedAt } });
  });

  it("note connections are scoped to the session user and 404 when missing", async () => {
    queries.getNoteConnectionsForUser.mockResolvedValue(null);
    const result = await callRoute(
      import("@/app/api/notes/[noteId]/connections/route"),
      "/api/notes/n1/connections",
      { noteId: "n1" },
    );
    expect(result.body).toMatchObject({ errorCode: "notes.notFound" });
    expect(queries.getNoteConnectionsForUser).toHaveBeenCalledWith(
      "user-1",
      "n1",
    );
  });

  it("search skips the query below the minimum length", async () => {
    const route = import("@/app/api/search/route");
    const short = await callRoute(route, "/api/search?q=a");
    await callRoute(route, "/api/search?q=%20mitosis%20");

    expect(short.body).toEqual({
      notes: [],
      files: [],
      quizzes: [],
      conceptMaps: [],
      flashcards: [],
    });
    expect(queries.getSearchDataForUser).toHaveBeenCalledTimes(1);
    expect(queries.getSearchDataForUser).toHaveBeenCalledWith(
      "user-1",
      "mitosis",
    );
  });

  it("folder options read for the user", async () => {
    await callRoute(
      import("@/app/api/folders/options/route"),
      "/api/folders/options",
    );

    expect(queries.getAllFoldersWithPathsForUser).toHaveBeenCalledWith(
      "user-1",
    );
  });

  it("folder documents reads one owned folder", async () => {
    queries.getFolderDocumentsForUser.mockResolvedValue([{ id: "note-1" }]);

    const result = await callRoute(
      import("@/app/api/folders/[folderId]/documents/route"),
      "/api/folders/s1/documents",
      { folderId: "s1" },
    );

    expect(result).toEqual({ status: 200, body: [{ id: "note-1" }] });
    expect(queries.getFolderDocumentsForUser).toHaveBeenCalledWith(
      "user-1",
      "s1",
    );
  });

  it("folder deletion summary reads one owned folder", async () => {
    const summary = {
      nestedFolderCount: 1,
      noteCount: 2,
      fileCount: 0,
      flashcardCount: 3,
    };
    queries.getFolderDeletionSummaryForUser.mockResolvedValue(summary);

    const result = await callRoute(
      import("@/app/api/folders/[folderId]/deletion-summary/route"),
      "/api/folders/s1/deletion-summary",
      { folderId: "s1" },
    );

    expect(result).toEqual({ status: 200, body: summary });
    expect(queries.getFolderDeletionSummaryForUser).toHaveBeenCalledWith(
      "user-1",
      "s1",
    );
  });

  it("folder deletion summary is not found for a folder the user does not own", async () => {
    queries.getFolderDeletionSummaryForUser.mockResolvedValue(null);

    const result = await callRoute(
      import("@/app/api/folders/[folderId]/deletion-summary/route"),
      "/api/folders/s1/deletion-summary",
      { folderId: "s1" },
    );

    expect(result.status).toBe(404);
  });
});
