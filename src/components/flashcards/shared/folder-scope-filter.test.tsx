import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderScopeFilter } from "@/components/flashcards/shared/folder-scope-filter";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { FolderOption } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const replaceMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

const now = new Date();
const folders: FolderOption[] = [
  {
    id: "classifiers",
    name: "classifiers",
    path: "ML::classifiers",
    parentFolderId: null,
    userId: "user-1",
    createdAt: now,
    updatedAt: now,
  },
];

describe("FolderScopeFilter", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    window.history.replaceState(null, "", "/");
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  // Regression: changing the folder rebuilt the URL from the folder alone,
  // which wiped the search the user had typed.
  it("keeps the search and card filter when the folder is cleared", async () => {
    window.history.replaceState(
      null,
      "",
      "/flashcards?folderId=classifiers&search=b-tree&filter=archived",
    );
    await act(async () => {
      root.render(
        <TooltipProvider>
          <FolderScopeFilter folders={folders} selectedFolderId="classifiers" />
        </TooltipProvider>,
      );
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Show all folders"]',
        )
        ?.click();
    });

    expect(replaceMock).toHaveBeenCalledWith(
      "/flashcards?search=b-tree&filter=archived",
    );
  });

  it("shows the picked folder's own name, with its full path on hover", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <FolderScopeFilter folders={folders} selectedFolderId="classifiers" />
        </TooltipProvider>,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Filter by folder"]',
    );
    expect(trigger?.textContent).toBe("classifiers");
    expect(trigger?.querySelector("[title]")?.getAttribute("title")).toBe(
      "ML › classifiers",
    );
  });
});
