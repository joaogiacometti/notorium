import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddFileDialog } from "@/components/files/add-file-dialog";
import type { CreateFileResult } from "@/features/files/types";
import type { FolderOption } from "@/features/folders/types";
import type { UploadFileDocumentInput } from "@/lib/attachments/upload-file-document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

class FakeFileUploader {
  readonly uploads: UploadFileDocumentInput[] = [];

  upload = async (
    input: UploadFileDocumentInput,
  ): Promise<CreateFileResult> => {
    this.uploads.push(input);
    return { success: true, folderId: input.folderId, fileId: "pdf-1" };
  };
}

let uploader = new FakeFileUploader();

vi.mock("@/lib/attachments/upload-file-document", () => ({
  uploadFileDocument: (input: UploadFileDocumentInput) =>
    uploader.upload(input),
}));

vi.mock("@/app/actions/folders", () => ({
  createFolder: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn() },
}));

const folders: FolderOption[] = [
  {
    id: "folder-1",
    userId: "user-1",
    parentFolderId: null,
    name: "Biology",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    path: "Biology",
  },
];

describe("AddFileDialog with a folder picker", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    uploader = new FakeFileUploader();
    queryClient = new QueryClient();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderDialog(
    folderId: string | undefined,
    onSuccess: (fileId: string, folderId: string) => void = vi.fn(),
  ) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <AddFileDialog
            folderId={folderId}
            folders={folders}
            open
            onOpenChange={vi.fn()}
            onSuccess={onSuccess}
          />
        </QueryClientProvider>,
      );
    });
  }

  async function pickFileAndSubmit() {
    const input = document.querySelector<HTMLInputElement>(
      "#form-add-file-file",
    );
    const form = document.querySelector<HTMLFormElement>("#form-add-file");
    if (!input || !form) {
      throw new Error("Expected the file input and form to render");
    }
    const file = new File(["%PDF-1.7"], "Cell Biology.pdf", {
      type: "application/pdf",
    });
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      form.requestSubmit();
    });
  }

  it("uploads to the preselected folder and reports it on success", async () => {
    const onSuccess = vi.fn();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await renderDialog("folder-1", onSuccess);
    await pickFileAndSubmit();

    expect(uploader.uploads).toHaveLength(1);
    expect(uploader.uploads[0]).toMatchObject({
      folderId: "folder-1",
      title: "Cell Biology",
    });
    expect(onSuccess).toHaveBeenCalledWith("pdf-1", "folder-1");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["search-data"] });
  });

  it("does not upload until a folder is chosen", async () => {
    await renderDialog(undefined);
    await pickFileAndSubmit();

    expect(uploader.uploads).toEqual([]);
  });
});
