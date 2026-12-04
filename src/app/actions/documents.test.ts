import { beforeEach, describe, expect, it, vi } from "vitest";

const { moveNoteForUserMock, moveFileForUserMock, revalidateAppShellMock } =
  vi.hoisted(() => ({
    moveNoteForUserMock: vi.fn(),
    moveFileForUserMock: vi.fn(),
    revalidateAppShellMock: vi.fn(),
  }));

vi.mock("@/lib/auth/auth", () => ({
  getAuthenticatedUserId: async () => "user-1",
}));
vi.mock("@/features/notes/mutations", () => ({
  moveNoteForUser: moveNoteForUserMock,
}));
vi.mock("@/features/files/mutations", () => ({
  moveFileForUser: moveFileForUserMock,
}));
vi.mock("@/lib/server/revalidate-views", () => ({
  revalidateAppShell: revalidateAppShellMock,
}));

const moved = { success: true, folderId: "s2", previousFolderId: "s1" };

describe("moveDocument", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    moveNoteForUserMock.mockResolvedValue(moved);
    moveFileForUserMock.mockResolvedValue(moved);
  });

  it("moves a file through the file mutation", async () => {
    const { moveDocument } = await import("@/app/actions/documents");

    const result = await moveDocument({
      kind: "file",
      id: "p1",
      folderId: "s2",
    });

    expect(result).toEqual(moved);
    expect(moveFileForUserMock).toHaveBeenCalledWith("user-1", {
      id: "p1",
      folderId: "s2",
    });
    expect(moveNoteForUserMock).not.toHaveBeenCalled();
    expect(revalidateAppShellMock).toHaveBeenCalledOnce();
  });

  it("moves a note through the note mutation", async () => {
    const { moveDocument } = await import("@/app/actions/documents");

    await moveDocument({ kind: "note", id: "n1", folderId: "s2" });

    expect(moveNoteForUserMock).toHaveBeenCalledWith("user-1", {
      id: "n1",
      folderId: "s2",
    });
    expect(moveFileForUserMock).not.toHaveBeenCalled();
  });

  it("rejects an unknown document kind", async () => {
    const { moveDocument } = await import("@/app/actions/documents");

    const result = await moveDocument({
      kind: "video" as "file",
      id: "v1",
      folderId: "s2",
    });

    expect(result).toMatchObject({ errorCode: "documents.invalidData" });
    expect(revalidateAppShellMock).not.toHaveBeenCalled();
  });
});
