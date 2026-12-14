// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getDroppedFiles,
  hasDraggedFiles,
} from "@/components/files/file-drag-events";
import {
  resolveDroppedFileTitle,
  uploadDroppedFilesToFolder,
} from "@/components/files/folder-file-drop-upload";
import type { CreateFileResult } from "@/features/files/types";
import type { UploadFileDocumentInput } from "@/lib/attachments/upload-file-document";
import { actionError } from "@/lib/server/server-action-errors";
import { buildEpubFixture } from "@/test/epub-fixture";

const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

const busyEvents: Array<{
  type: "start" | "end";
  folderId: string;
  label: string;
}> = [];

vi.mock("@/components/folders/tree/folder-busy-store", () => ({
  markFolderBusy: (folderId: string, label: string) => {
    busyEvents.push({ type: "start", folderId, label });
    return () => {
      busyEvents.push({ type: "end", folderId, label });
    };
  },
}));

class FakeDropUploader {
  readonly uploads: UploadFileDocumentInput[] = [];
  private readonly responses: CreateFileResult[];

  constructor(responses: CreateFileResult[] = []) {
    this.responses = [...responses];
  }

  upload = async (
    input: UploadFileDocumentInput,
  ): Promise<CreateFileResult> => {
    this.uploads.push(input);
    const next = this.responses.shift();
    if (next) {
      return next;
    }
    return {
      success: true,
      folderId: input.folderId,
      fileId: `file-${this.uploads.length}`,
    };
  };
}

function pdfFile(name: string, content = "%PDF-1.7"): File {
  return new File([content], name, { type: "application/pdf" });
}

function epubFile(title: string, fileName: string): File {
  const bytes = buildEpubFixture({
    title,
    chapters: [{ title: "One", paragraphs: ["Call me Ishmael."] }],
  });
  return new File([bytes.slice().buffer], fileName, { type: "" });
}

describe("file drag helpers", () => {
  it("recognizes external file drags from dataTransfer.types", () => {
    expect(hasDraggedFiles({ types: ["Files"] })).toBe(true);
    expect(hasDraggedFiles({ types: ["text/plain", "text/uri-list"] })).toBe(
      false,
    );
    expect(hasDraggedFiles(null)).toBe(false);
  });

  it("extracts files from dataTransfer.files", () => {
    const file = pdfFile("Notes.pdf");
    expect(getDroppedFiles({ files: [file] as unknown as FileList })).toEqual([
      file,
    ]);
    expect(getDroppedFiles(null)).toEqual([]);
  });
});

describe("uploadDroppedFilesToFolder", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
    busyEvents.length = 0;
    queryClient = new QueryClient();
  });

  it("uploads a dropped PDF, toggles folder busy state, refreshes, and offers an Open action", async () => {
    const uploader = new FakeDropUploader([
      { success: true, folderId: "folder-1", fileId: "file-42" },
    ]);
    const refresh = vi.fn();
    const open = vi.fn();
    const onUploaded = vi.fn();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await uploadDroppedFilesToFolder(
      "folder-1",
      [pdfFile("Linear Algebra.pdf")],
      { queryClient, refresh, open, onUploaded },
      { uploadFile: uploader.upload, resolveTitle: resolveDroppedFileTitle },
    );

    expect(uploader.uploads).toHaveLength(1);
    expect(uploader.uploads[0]).toMatchObject({
      folderId: "folder-1",
      title: "Linear Algebra",
    });
    expect(busyEvents).toEqual([
      { type: "start", folderId: "folder-1", label: "Uploading file" },
      { type: "end", folderId: "folder-1", label: "Uploading file" },
    ]);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["folder-documents", "folder-1"],
    });
    expect(onUploaded).toHaveBeenCalledWith("folder-1");
    expect(refresh).toHaveBeenCalledTimes(1);

    expect(toastSuccess).toHaveBeenCalledTimes(1);
    const [message, options] = toastSuccess.mock.calls[0] as [
      string,
      { action?: { label: string; onClick: () => void } },
    ];
    expect(message).toContain("Linear Algebra");
    expect(options.action?.label).toBe("Open");
    options.action?.onClick();
    expect(open).toHaveBeenCalledWith(
      "/folders/folder-1/documents/files/file-42",
    );
  });

  it("uploads multiple files and reads EPUB book titles", async () => {
    const uploader = new FakeDropUploader();
    const refresh = vi.fn();

    await uploadDroppedFilesToFolder(
      "folder-1",
      [pdfFile("Lecture 1.pdf"), epubFile("Moby-Dick", "melville_1851.epub")],
      { queryClient, refresh, open: vi.fn() },
      { uploadFile: uploader.upload, resolveTitle: resolveDroppedFileTitle },
    );

    expect(uploader.uploads.map((item) => item.title)).toEqual([
      "Lecture 1",
      "Moby-Dick",
    ]);
    expect(toastSuccess).toHaveBeenCalledWith("Added 2 files");
    expect(toastError).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported files before starting an upload", async () => {
    const uploader = new FakeDropUploader();
    const refresh = vi.fn();

    await uploadDroppedFilesToFolder(
      "folder-1",
      [new File(["hello"], "notes.txt", { type: "text/plain" })],
      { queryClient, refresh, open: vi.fn() },
      { uploadFile: uploader.upload, resolveTitle: resolveDroppedFileTitle },
    );

    expect(uploader.uploads).toEqual([]);
    expect(busyEvents).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith("Choose a PDF or EPUB file.");
  });

  it("skips invalid files in a mixed drop and uploads the valid ones", async () => {
    const uploader = new FakeDropUploader();

    await uploadDroppedFilesToFolder(
      "folder-1",
      [
        new File(["hello"], "notes.txt", { type: "text/plain" }),
        pdfFile("Valid.pdf"),
      ],
      { queryClient, refresh: vi.fn(), open: vi.fn() },
      { uploadFile: uploader.upload, resolveTitle: resolveDroppedFileTitle },
    );

    expect(uploader.uploads).toHaveLength(1);
    expect(uploader.uploads[0].title).toBe("Valid");
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledTimes(1);
  });

  it("stops remaining uploads when the folder reaches its file limit", async () => {
    const uploader = new FakeDropUploader([
      { success: true, folderId: "folder-1", fileId: "file-1" },
      actionError("limits.fileLimit"),
    ]);

    await uploadDroppedFilesToFolder(
      "folder-1",
      [pdfFile("One.pdf"), pdfFile("Two.pdf"), pdfFile("Three.pdf")],
      { queryClient, refresh: vi.fn(), open: vi.fn() },
      { uploadFile: uploader.upload, resolveTitle: resolveDroppedFileTitle },
    );

    expect(uploader.uploads).toHaveLength(2);
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledTimes(1);
  });
});
