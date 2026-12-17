import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CreateClientUploadTokenInput,
  StoredBlobHead,
} from "@/lib/media-storage/provider";

const {
  insertedRows,
  getFolderRecordForUserMock,
  countFilesByFolderForUserMock,
  getMediaStorageProviderMock,
  consumeUserDailyRateLimitMock,
} = vi.hoisted(() => ({
  insertedRows: [] as unknown[],
  getFolderRecordForUserMock: vi.fn(),
  countFilesByFolderForUserMock: vi.fn(),
  getMediaStorageProviderMock: vi.fn(),
  consumeUserDailyRateLimitMock: vi.fn(),
}));

vi.mock("@/db/index", () => ({
  getDb: () => ({
    insert: () => ({
      values: async (row: unknown) => {
        insertedRows.push(row);
      },
    }),
  }),
}));
vi.mock("@/db/schema", () => ({ file: "file_table" }));
vi.mock("@/features/folders/queries", () => ({
  getFolderRecordForUser: getFolderRecordForUserMock,
}));
vi.mock("@/features/files/queries", () => ({
  countFilesByFolderForUser: countFilesByFolderForUserMock,
}));
vi.mock("@/lib/media-storage/provider", () => ({
  getMediaStorageProvider: getMediaStorageProviderMock,
}));
vi.mock("@/lib/rate-limit/user-rate-limit", () => ({
  consumeUserDailyRateLimit: consumeUserDailyRateLimitMock,
}));

import {
  createFileForUser,
  prepareFileUploadForUser,
} from "@/features/files/upload-mutations";
import { LIMITS } from "@/lib/config/limits";

class FileStorageFake {
  readonly tokens: CreateClientUploadTokenInput[] = [];
  readonly blobs = new Map<string, StoredBlobHead>();

  async createClientUploadToken(input: CreateClientUploadTokenInput) {
    this.tokens.push(input);
    return "client-token";
  }

  async headBlob(pathname: string): Promise<StoredBlobHead | null> {
    return this.blobs.get(pathname) ?? null;
  }
}

const OWN_PDF = "notorium/files/user-1/id-book.pdf";

function createInput(blobPathname = OWN_PDF) {
  return {
    folderId: "folder-1",
    title: "Book",
    fileName: "book.pdf",
    blobPathname,
  };
}

let storage: FileStorageFake;

beforeEach(() => {
  vi.clearAllMocks();
  insertedRows.length = 0;
  storage = new FileStorageFake();
  getMediaStorageProviderMock.mockResolvedValue(storage);
  getFolderRecordForUserMock.mockResolvedValue({ id: "folder-1" });
  countFilesByFolderForUserMock.mockResolvedValue(0);
  consumeUserDailyRateLimitMock.mockResolvedValue({ limited: false });
});

describe("prepareFileUploadForUser", () => {
  it("issues a token limited to supported types for a pathname under the user's prefix", async () => {
    const result = await prepareFileUploadForUser("user-1", {
      folderId: "folder-1",
      fileName: "book.pdf",
      sizeBytes: 1024,
    });

    expect(result).toMatchObject({
      success: true,
      clientToken: "client-token",
    });
    expect(consumeUserDailyRateLimitMock).toHaveBeenCalledExactlyOnceWith({
      userId: "user-1",
      prefix: LIMITS.fileUploadRateLimitPrefix,
      limit: LIMITS.fileUploadRateLimitPerDay,
    });
    expect(storage.tokens[0]).toMatchObject({
      maximumSizeInBytes: LIMITS.fileMaxBytes,
      allowedContentTypes: ["application/pdf", "application/epub+zip"],
    });
    expect(storage.tokens[0]?.pathname).toMatch(
      /^notorium\/files\/user-1\/[0-9a-f-]{36}-book\.pdf$/,
    );
  });

  it("rejects a file over the size limit before charging the quota", async () => {
    const result = await prepareFileUploadForUser("user-1", {
      folderId: "folder-1",
      fileName: "big.pdf",
      sizeBytes: LIMITS.fileMaxBytes + 1,
    });

    expect(result).toMatchObject({ errorCode: "limits.fileSizeLimit" });
    expect(consumeUserDailyRateLimitMock).not.toHaveBeenCalled();
  });

  it("rejects a folder that already holds the maximum files", async () => {
    countFilesByFolderForUserMock.mockResolvedValue(LIMITS.maxFilesPerFolder);

    const result = await prepareFileUploadForUser("user-1", {
      folderId: "folder-1",
      fileName: "book.pdf",
      sizeBytes: 1024,
    });

    expect(result).toMatchObject({
      errorCode: "limits.fileLimit",
      errorParams: { max: LIMITS.maxFilesPerFolder },
    });
    expect(consumeUserDailyRateLimitMock).not.toHaveBeenCalled();
    expect(storage.tokens).toHaveLength(0);
  });

  it("stops at the daily upload quota", async () => {
    consumeUserDailyRateLimitMock.mockResolvedValue({
      limited: true,
    });

    const result = await prepareFileUploadForUser("user-1", {
      folderId: "folder-1",
      fileName: "book.pdf",
      sizeBytes: 1024,
    });

    expect(result).toMatchObject({ errorCode: "limits.fileUploadsPerDay" });
    expect(storage.tokens).toHaveLength(0);
  });
});

describe("createFileForUser", () => {
  it("registers an uploaded PDF with its stored type and size", async () => {
    storage.blobs.set(OWN_PDF, { size: 2048, contentType: "application/pdf" });

    const result = await createFileForUser("user-1", createInput());

    expect(result).toMatchObject({ success: true, folderId: "folder-1" });
    expect(consumeUserDailyRateLimitMock).not.toHaveBeenCalled();
    expect(insertedRows[0]).toMatchObject({
      type: "pdf",
      title: "Book",
      blobPathname: OWN_PDF,
      sizeBytes: 2048,
      userId: "user-1",
    });
  });

  it("registers an uploaded EPUB as an EPUB from its stored type", async () => {
    storage.blobs.set(OWN_PDF, {
      size: 4096,
      contentType: "application/epub+zip",
    });

    await createFileForUser("user-1", createInput());

    expect(insertedRows[0]).toMatchObject({ type: "epub", sizeBytes: 4096 });
  });

  it.each([
    "notorium/files/user-2/id-book.pdf",
    "notorium/notes/user-1/id-image.png",
    "../secret",
  ])("refuses a file the user did not upload: %s", async (path) => {
    const result = await createFileForUser("user-1", createInput(path));

    expect(result).toMatchObject({ errorCode: "files.invalidData" });
    expect(insertedRows).toHaveLength(0);
  });

  it("refuses a stored file of an unsupported type", async () => {
    storage.blobs.set(OWN_PDF, { size: 10, contentType: "text/html" });

    const result = await createFileForUser("user-1", createInput());

    expect(result).toMatchObject({ errorCode: "files.unsupportedType" });
    expect(consumeUserDailyRateLimitMock).not.toHaveBeenCalled();
  });

  it("refuses a stored file over the size limit", async () => {
    storage.blobs.set(OWN_PDF, {
      size: LIMITS.fileMaxBytes + 1,
      contentType: "application/pdf",
    });

    const result = await createFileForUser("user-1", createInput());

    expect(result).toMatchObject({ errorCode: "limits.fileSizeLimit" });
  });

  it("reports an upload that never reached storage", async () => {
    const result = await createFileForUser("user-1", createInput());

    expect(result).toMatchObject({ errorCode: "files.uploadMissing" });
  });
});
