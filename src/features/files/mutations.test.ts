import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  updateCalls,
  updateReturning,
  getFileByIdForUserMock,
  getFolderRecordForUserMock,
  countFilesByFolderForUserMock,
} = vi.hoisted(() => ({
  updateCalls: [] as Record<string, unknown>[],
  updateReturning: { rows: [] as { folderId: string }[] },
  getFileByIdForUserMock: vi.fn(),
  getFolderRecordForUserMock: vi.fn(),
  countFilesByFolderForUserMock: vi.fn(),
}));

vi.mock("@/db/index", () => ({
  getDb: () => ({
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updateCalls.push(values);
        const where = Promise.resolve();
        return {
          where: () =>
            Object.assign(where, {
              returning: async () => updateReturning.rows,
            }),
        };
      },
    }),
  }),
}));
vi.mock("@/features/files/queries", () => ({
  getFileByIdForUser: getFileByIdForUserMock,
  countFilesByFolderForUser: countFilesByFolderForUserMock,
}));
vi.mock("@/features/folders/queries", () => ({
  getFolderRecordForUser: getFolderRecordForUserMock,
}));

import {
  moveFileForUser,
  saveFileReadingLocationForUser,
  saveFileReadingPageForUser,
} from "@/features/files/mutations";
import { LIMITS } from "@/lib/config/limits";

beforeEach(() => {
  vi.clearAllMocks();
  updateCalls.length = 0;
  updateReturning.rows = [{ folderId: "folder-1" }];
  getFileByIdForUserMock.mockResolvedValue({ id: "p1", folderId: "folder-1" });
  getFolderRecordForUserMock.mockResolvedValue({ id: "folder-2" });
  countFilesByFolderForUserMock.mockResolvedValue(0);
});

describe("saveFileReadingPageForUser", () => {
  it("stores the page and page count without touching updatedAt", async () => {
    const result = await saveFileReadingPageForUser("user-1", {
      id: "p1",
      page: 12,
      pageCount: 340,
    });

    expect(result).toEqual({ success: true, folderId: "folder-1" });
    expect(updateCalls[0]).toMatchObject({ lastPage: 12, pageCount: 340 });
    expect(updateCalls[0]?.updatedAt).toBeDefined();
    expect(updateCalls[0]?.updatedAt).not.toBeInstanceOf(Date);
  });

  it("clamps a page beyond the document to its last page", async () => {
    await saveFileReadingPageForUser("user-1", {
      id: "p1",
      page: 999,
      pageCount: 340,
    });

    expect(updateCalls[0]).toMatchObject({ lastPage: 340 });
  });

  it("reports a file the user does not own", async () => {
    updateReturning.rows = [];

    const result = await saveFileReadingPageForUser("user-1", {
      id: "other",
      page: 1,
      pageCount: 1,
    });

    expect(result).toMatchObject({ errorCode: "files.notFound" });
  });
});

describe("saveFileReadingLocationForUser", () => {
  it("stores the location and progress without touching updatedAt", async () => {
    const result = await saveFileReadingLocationForUser("user-1", {
      id: "e1",
      location: "epubcfi(/6/4!/4/2/1:0)",
      progress: 0.25,
    });

    expect(result).toEqual({ success: true, folderId: "folder-1" });
    expect(updateCalls[0]).toMatchObject({
      lastLocation: "epubcfi(/6/4!/4/2/1:0)",
      progress: 0.25,
    });
    expect(updateCalls[0]?.updatedAt).not.toBeInstanceOf(Date);
  });

  it("reports a file the user does not own or that is not an EPUB", async () => {
    updateReturning.rows = [];

    const result = await saveFileReadingLocationForUser("user-1", {
      id: "other",
      location: "epubcfi(/6/2!)",
      progress: 0,
    });

    expect(result).toMatchObject({ errorCode: "files.notFound" });
  });
});

describe("moveFileForUser", () => {
  it("reparents the file and reports both folders", async () => {
    const result = await moveFileForUser("user-1", {
      id: "p1",
      folderId: "folder-2",
    });

    expect(result).toEqual({
      success: true,
      folderId: "folder-2",
      previousFolderId: "folder-1",
    });
    expect(updateCalls[0]).toEqual({ folderId: "folder-2" });
  });

  it("rejects a destination at its file limit", async () => {
    countFilesByFolderForUserMock.mockResolvedValue(LIMITS.maxFilesPerFolder);

    const result = await moveFileForUser("user-1", {
      id: "p1",
      folderId: "folder-2",
    });

    expect(result).toMatchObject({ errorCode: "limits.fileLimit" });
    expect(updateCalls).toHaveLength(0);
  });

  it("is a no-op when the folder is unchanged", async () => {
    const result = await moveFileForUser("user-1", {
      id: "p1",
      folderId: "folder-1",
    });

    expect(result).toMatchObject({ success: true, folderId: "folder-1" });
    expect(updateCalls).toHaveLength(0);
  });
});
