import { beforeEach, describe, expect, it, vi } from "vitest";

const getNotesByFolderForUserMock = vi.fn();

const getFilesByFolderForUserMock = vi.fn();

const getQuizzesByFolderForUserMock = vi.fn();

const getConceptMapsByFolderForUserMock = vi.fn();

vi.mock("@/features/notes/queries", () => ({
  getNotesByFolderForUser: getNotesByFolderForUserMock,
}));

vi.mock("@/features/files/queries", () => ({
  getFilesByFolderForUser: getFilesByFolderForUserMock,
}));

vi.mock("@/features/quizzes/queries", () => ({
  getQuizzesByFolderForUser: getQuizzesByFolderForUserMock,
}));

vi.mock("@/features/concept-maps/queries", () => ({
  getConceptMapsByFolderForUser: getConceptMapsByFolderForUserMock,
}));

describe("document queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getFilesByFolderForUserMock.mockResolvedValue([]);
    getQuizzesByFolderForUserMock.mockResolvedValue([]);
    getConceptMapsByFolderForUserMock.mockResolvedValue([]);
  });

  it("lists a folder's notes in recency order", async () => {
    getNotesByFolderForUserMock.mockResolvedValueOnce([
      {
        id: "older",
        title: "Older",
        folderId: "folder",
        updatedAt: new Date("2026-04-19"),
      },
      {
        id: "newer",
        title: "Newer",
        folderId: "folder",
        updatedAt: new Date("2026-04-21"),
      },
    ]);
    const { getFolderDocumentsForUser } = await import(
      "@/features/documents/queries"
    );

    const documents = await getFolderDocumentsForUser("user", "folder");

    expect(documents.map(({ id, kind }) => ({ id, kind }))).toEqual([
      { id: "newer", kind: "note" },
      { id: "older", kind: "note" },
    ]);
    expect(getNotesByFolderForUserMock).toHaveBeenCalledWith("user", "folder");
  });

  it("interleaves notes and files by recency", async () => {
    getNotesByFolderForUserMock.mockResolvedValueOnce([
      {
        id: "note",
        title: "Note",
        folderId: "folder",
        updatedAt: new Date("2026-04-19"),
      },
    ]);
    getFilesByFolderForUserMock.mockResolvedValueOnce([
      {
        id: "pdf",
        title: "Book",
        folderId: "folder",
        updatedAt: new Date("2026-04-20"),
        type: "pdf",
      },
    ]);
    const { getFolderDocumentsForUser } = await import(
      "@/features/documents/queries"
    );

    const documents = await getFolderDocumentsForUser("user", "folder");

    expect(documents).toEqual([
      expect.objectContaining({ id: "pdf", kind: "file", type: "pdf" }),
      expect.objectContaining({ id: "note", kind: "note" }),
    ]);
  });
});
