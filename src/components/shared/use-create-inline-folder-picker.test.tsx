import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import type { FolderOption } from "@/features/folders/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { waitForReact } from "@/test/wait-for-react";

const createFolderMock = vi.fn();
const getFolderOptionsMock = vi.fn();
const { toastErrorMock } = vi.hoisted(() => ({ toastErrorMock: vi.fn() }));

vi.mock("server-only", () => ({}));

vi.mock("@/app/actions/folders", () => ({
  createFolder: (...args: unknown[]) => createFolderMock(...args),
}));

vi.mock("@/lib/read-api/folders", () => ({
  fetchFolderOptions: (...args: unknown[]) => getFolderOptionsMock(...args),
}));

vi.mock("sonner", () => ({
  toast: { error: toastErrorMock },
}));

vi.mock("@/lib/server/server-action-errors", () => ({
  t: (code: string) => code,
}));

interface ProbeProps {
  initialFolders?: FolderOption[];
  loadFoldersOnOpen?: boolean;
}

function Probe({ initialFolders, loadFoldersOnOpen }: Readonly<ProbeProps>) {
  const [selectedFolderId, setSelectedFolderId] = useState("");
  const { folders, handleCreateFolder } = useCreateInlineFolderPicker({
    initialFolders,
    open: true,
    loadFoldersOnOpen,
    onFolderCreated: setSelectedFolderId,
  });

  return (
    <>
      <span data-testid="folders">{folders.map((s) => s.path).join(",")}</span>
      <span data-testid="selected">{selectedFolderId}</span>
      <button
        type="button"
        onClick={() => {
          void handleCreateFolder("Biology");
        }}
      >
        Create
      </button>
    </>
  );
}

describe("useCreateInlineFolderPicker", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  async function renderPickers(children: ReactNode) {
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>,
      ),
    );
  }

  function folderLists() {
    return Array.from(
      container.querySelectorAll('[data-testid="folders"]'),
      (element) => element.textContent,
    );
  }

  it("loads, creates, refreshes, and selects a new folder", async () => {
    getFolderOptionsMock
      .mockResolvedValueOnce([{ id: "folder-1", name: "Math", path: "Math" }])
      .mockResolvedValueOnce([
        { id: "folder-2", name: "Biology", path: "Biology" },
      ]);
    createFolderMock.mockResolvedValue({
      success: true,
      folderId: "folder-2",
    });

    await renderPickers(<Probe loadFoldersOnOpen />);
    await waitForReact(() => expect(folderLists()).toEqual(["Math"]));

    await act(async () => {
      container.querySelector("button")?.click();
    });

    expect(createFolderMock).toHaveBeenCalledWith({
      name: "Biology",
    });
    await waitForReact(() => expect(folderLists()).toEqual(["Biology"]));
    expect(
      container.querySelector('[data-testid="selected"]')?.textContent,
    ).toBe("folder-2");
    expect(queryClient.getQueryData(libraryKeys.folderOptions)).toEqual([
      { id: "folder-2", name: "Biology", path: "Biology" },
    ]);
  });

  it("updates every mounted folder picker after inline creation", async () => {
    let options = [{ id: "folder-1", name: "Math", path: "Math" }];
    getFolderOptionsMock.mockImplementation(async () => options);
    createFolderMock.mockImplementation(async () => {
      options = [
        ...options,
        { id: "folder-2", name: "Biology", path: "Biology" },
      ];
      return { success: true, folderId: "folder-2" };
    });
    await renderPickers(
      <>
        <Probe loadFoldersOnOpen />
        <Probe loadFoldersOnOpen />
      </>,
    );
    await act(async () => {
      container.querySelector("button")?.click();
    });
    await waitForReact(() =>
      expect(folderLists()).toEqual(["Math,Biology", "Math,Biology"]),
    );
  });

  it("keeps the initial folders and reports a failed load on open", async () => {
    getFolderOptionsMock.mockRejectedValueOnce(new Error("network down"));

    await renderPickers(
      <Probe
        initialFolders={
          [
            {
              id: "folder-1",
              name: "Math",
              path: "Math",
            },
          ] as FolderOption[]
        }
        loadFoldersOnOpen
      />,
    );
    await waitForReact(() =>
      expect(toastErrorMock).toHaveBeenCalledWith("Could not load folders."),
    );
    expect(folderLists()).toEqual(["Math"]);
  });

  it("still selects the created folder when the list refresh fails", async () => {
    getFolderOptionsMock.mockRejectedValueOnce(new Error("network down"));
    createFolderMock.mockResolvedValue({
      success: true,
      folderId: "folder-2",
    });

    await renderPickers(<Probe />);
    await act(async () => {
      container.querySelector("button")?.click();
    });

    expect(
      container.querySelector('[data-testid="selected"]')?.textContent,
    ).toBe("folder-2");
    expect(toastErrorMock).toHaveBeenCalledWith("Could not load folders.");
  });
});
