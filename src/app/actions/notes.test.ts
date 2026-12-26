import { beforeEach, describe, expect, it, vi } from "vitest";
import { testDocument } from "@/test/document";

const {
  createNoteForUserMock,
  editNoteForUserMock,
  deleteNoteForUserMock,
  revalidateAppShellMock,
  revalidateDocumentPageMock,
} = vi.hoisted(() => ({
  createNoteForUserMock: vi.fn(),
  editNoteForUserMock: vi.fn(),
  deleteNoteForUserMock: vi.fn(),
  revalidateAppShellMock: vi.fn(),
  revalidateDocumentPageMock: vi.fn(),
}));

vi.mock("@/lib/auth/auth", () => ({
  getAuthenticatedUserId: async () => "user-1",
}));
vi.mock("@/features/notes/mutations", () => ({
  createNoteForUser: createNoteForUserMock,
  editNoteForUser: editNoteForUserMock,
  deleteNoteForUser: deleteNoteForUserMock,
}));
vi.mock("@/lib/server/revalidate-views", () => ({
  revalidateAppShell: revalidateAppShellMock,
  revalidateDocumentPage: revalidateDocumentPageMock,
}));

describe("editNote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    editNoteForUserMock.mockResolvedValue({
      success: true,
      folderId: "folder-1",
    });
  });

  it("revalidates the note page on title-only renames", async () => {
    const { editNote } = await import("@/app/actions/notes");

    const result = await editNote({ id: "note-1", title: "Renamed" });

    expect(result).toEqual({ success: true, folderId: "folder-1" });
    expect(revalidateDocumentPageMock).toHaveBeenCalledWith(
      "note",
      "folder-1",
      "note-1",
    );
  });

  it("skips page revalidation on full-document autosaves", async () => {
    const { editNote } = await import("@/app/actions/notes");

    const result = await editNote({
      id: "note-1",
      title: "Draft",
      content: testDocument("<p>Updated body</p>"),
    });

    expect(result).toEqual({ success: true, folderId: "folder-1" });
    expect(revalidateDocumentPageMock).not.toHaveBeenCalled();
  });
});
