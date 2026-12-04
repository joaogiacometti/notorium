import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/files", () => ({
  createFile: vi.fn(),
  prepareFileUpload: vi.fn(),
}));

vi.mock("@vercel/blob/client", () => ({ put: vi.fn() }));

import type {
  CreateFileForm,
  PrepareFileUploadForm,
} from "@/features/files/validation";
import {
  type FileStorageUpload,
  type FileUploadSteps,
  uploadFileDocument,
} from "@/lib/attachments/upload-file-document";
import { actionError } from "@/lib/server/server-action-errors";

class FakeFileUploadSteps implements FileUploadSteps {
  readonly uploads: FileStorageUpload[] = [];
  readonly created: CreateFileForm[] = [];
  prepareFails = false;
  storageFails = false;

  prepare = async (data: PrepareFileUploadForm) => {
    if (this.prepareFails) return actionError("limits.fileLimit");
    return {
      success: true as const,
      pathname: `notorium/files/u/id-${data.fileName}`,
      clientToken: "token",
    };
  };

  uploadFile = async (upload: FileStorageUpload) => {
    if (this.storageFails) throw new Error("network down");
    this.uploads.push(upload);
    upload.onProgress(100);
  };

  create = async (data: CreateFileForm) => {
    this.created.push(data);
    return { success: true as const, folderId: data.folderId, fileId: "p1" };
  };
}

function makeFile(): File {
  return new File(["%PDF-1.7"], "book.pdf", { type: "application/pdf" });
}

describe("uploadFileDocument", () => {
  it("uploads to the prepared pathname, then registers the document", async () => {
    const steps = new FakeFileUploadSteps();
    const onProgress = vi.fn();

    const result = await uploadFileDocument(
      { folderId: "s1", title: "Book", file: makeFile(), onProgress },
      steps,
    );

    expect(result).toEqual({ success: true, folderId: "s1", fileId: "p1" });
    expect(steps.uploads[0]?.pathname).toBe("notorium/files/u/id-book.pdf");
    expect(steps.created[0]).toEqual({
      folderId: "s1",
      title: "Book",
      fileName: "book.pdf",
      blobPathname: "notorium/files/u/id-book.pdf",
    });
    expect(steps.uploads[0]?.contentType).toBe("application/pdf");
    expect(onProgress).toHaveBeenCalledWith(100);
  });

  it("stores a PDF whose browser type is empty as a PDF", async () => {
    const steps = new FakeFileUploadSteps();
    const file = new File(["%PDF-1.7"], "book.pdf", { type: "" });

    await uploadFileDocument(
      { folderId: "s1", title: "Book", file, onProgress: vi.fn() },
      steps,
    );

    expect(steps.uploads[0]?.contentType).toBe("application/pdf");
  });

  it("refuses an unsupported file before asking the server", async () => {
    const steps = new FakeFileUploadSteps();
    const prepare = vi.spyOn(steps, "prepare");
    const file = new File(["text"], "notes.txt", { type: "text/plain" });

    const result = await uploadFileDocument(
      { folderId: "s1", title: "Notes", file, onProgress: vi.fn() },
      steps,
    );

    expect(result).toMatchObject({ errorCode: "files.unsupportedType" });
    expect(prepare).not.toHaveBeenCalled();
  });

  it("stops before uploading when the server refuses the upload", async () => {
    const steps = new FakeFileUploadSteps();
    steps.prepareFails = true;

    const result = await uploadFileDocument(
      { folderId: "s1", title: "Book", file: makeFile(), onProgress: vi.fn() },
      steps,
    );

    expect(result).toMatchObject({ errorCode: "limits.fileLimit" });
    expect(steps.uploads).toHaveLength(0);
  });

  it("returns an upload error instead of throwing when storage fails", async () => {
    const steps = new FakeFileUploadSteps();
    steps.storageFails = true;

    const result = await uploadFileDocument(
      { folderId: "s1", title: "Book", file: makeFile(), onProgress: vi.fn() },
      steps,
    );

    expect(result).toMatchObject({ errorCode: "attachments.uploadFailed" });
    expect(steps.created).toHaveLength(0);
  });
});
