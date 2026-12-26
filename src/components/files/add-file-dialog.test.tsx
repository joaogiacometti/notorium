import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddFileDialog } from "@/components/files/add-file-dialog";
import type { CreateFileResult } from "@/features/files/types";
import type { FolderOption } from "@/features/folders/types";
import type { UploadFileDocumentInput } from "@/lib/attachments/upload-file-document";
import { createDeferred } from "@/test/deferred";
import { buildEpubFixture } from "@/test/epub-fixture";
import { waitForReact } from "@/test/wait-for-react";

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
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    uploader = new FakeFileUploader();
    queryClient = new QueryClient();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    queryClient.clear();
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  function formElements() {
    const input = document.querySelector<HTMLInputElement>(
      "#form-add-file-file",
    );
    const form = document.querySelector<HTMLFormElement>("#form-add-file");
    const title = document.querySelector<HTMLInputElement>(
      "#form-add-file-title",
    );
    if (!input || !form || !title) {
      throw new Error("Expected the file input, title, and form to render");
    }
    return { input, form, title };
  }

  async function pickFile(file: File) {
    const { input } = formElements();
    Object.defineProperty(input, "files", {
      value: [file],
      configurable: true,
    });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  async function pickFileAndSubmit() {
    await pickFile(
      new File(["%PDF-1.7"], "Cell Biology.pdf", { type: "application/pdf" }),
    );
    await act(async () => {
      formElements().form.requestSubmit();
    });
  }

  function epubFile(title: string, fileName: string): File {
    const bytes = buildEpubFixture({
      title,
      chapters: [{ title: "One", paragraphs: ["Call me Ishmael."] }],
    });
    // Systems without a registered e-book type leave `type` empty.
    return new File([bytes.slice().buffer], fileName, { type: "" });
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

  it("titles an EPUB with the title the book declares", async () => {
    await renderDialog("folder-1");
    await pickFile(epubFile("Moby-Dick", "melville_1851.epub"));

    await waitForReact(() =>
      expect(formElements().title.value).toBe("Moby-Dick"),
    );
  });

  it("retitles when another file replaces the picked one", async () => {
    await renderDialog("folder-1");
    await pickFile(epubFile("Moby-Dick", "melville_1851.epub"));
    await waitForReact(() =>
      expect(formElements().title.value).toBe("Moby-Dick"),
    );

    await pickFile(
      new File(["%PDF-1.7"], "Cell Biology.pdf", { type: "application/pdf" }),
    );

    expect(formElements().title.value).toBe("Cell Biology");
  });

  it("keeps a title typed while the EPUB is read", async () => {
    const bookTitle = createDeferred<string>();
    const archive = await import("@/components/epubs/epub-archive");
    const readTitle = vi
      .spyOn(archive, "readEpubTitle")
      .mockReturnValueOnce(bookTitle.promise);
    await renderDialog("folder-1");
    await pickFile(epubFile("Moby-Dick", "melville_1851.epub"));
    await waitForReact(() => expect(readTitle).toHaveBeenCalledOnce());
    const { title } = formElements();
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setValue?.call(title, "My whale notes");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => bookTitle.resolve("Moby-Dick"));

    expect(title.value).toBe("My whale notes");
  });

  async function dropFileOnZone(file: File) {
    const dropZone = Array.from(document.querySelectorAll("button")).find(
      (button) =>
        button.textContent?.includes("Drop a PDF or EPUB here") ||
        button.textContent?.includes("Click or drop to replace"),
    );
    if (!dropZone) {
      throw new Error("Expected the file drop zone button to render");
    }
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", {
      value: { types: ["Files"], files: [file], dropEffect: "copy" },
    });
    await act(async () => {
      dropZone.dispatchEvent(event);
    });
  }

  it("does not upload until a folder is chosen", async () => {
    await renderDialog(undefined);
    await pickFileAndSubmit();

    expect(uploader.uploads).toEqual([]);
  });

  it("accepts a PDF dropped onto the drop zone and uploads it", async () => {
    const onSuccess = vi.fn();
    await renderDialog("folder-1", onSuccess);
    await dropFileOnZone(
      new File(["%PDF-1.7"], "Organic Chemistry.pdf", {
        type: "application/pdf",
      }),
    );

    expect(formElements().title.value).toBe("Organic Chemistry");
    await act(async () => {
      formElements().form.requestSubmit();
    });

    expect(uploader.uploads).toHaveLength(1);
    expect(uploader.uploads[0]).toMatchObject({
      folderId: "folder-1",
      title: "Organic Chemistry",
    });
    expect(onSuccess).toHaveBeenCalledWith("pdf-1", "folder-1");
  });

  it("accepts an EPUB dropped onto the drop zone and reads its title", async () => {
    await renderDialog("folder-1");
    await dropFileOnZone(epubFile("Moby-Dick", "melville_1851.epub"));

    await waitForReact(() =>
      expect(formElements().title.value).toBe("Moby-Dick"),
    );
  });

  it("shows a validation problem when an unsupported file is dropped", async () => {
    await renderDialog("folder-1");
    await dropFileOnZone(
      new File(["notes"], "readme.txt", { type: "text/plain" }),
    );
    await act(async () => {
      formElements().form.requestSubmit();
    });

    expect(document.body.textContent).toContain("Choose a PDF or EPUB file.");
    expect(uploader.uploads).toEqual([]);
  });
});
