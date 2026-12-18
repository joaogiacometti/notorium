import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderScopeFilter } from "@/components/flashcards/shared/folder-scope-filter";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { FolderOption } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const onChange = vi.fn();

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
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  it("clears the selected folder", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <FolderScopeFilter
            isPending={false}
            onChange={onChange}
            folders={folders}
            selectedFolderId="classifiers"
          />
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

    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("shows the picked folder's own name, with its full path on hover", async () => {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <FolderScopeFilter
            isPending={false}
            onChange={onChange}
            folders={folders}
            selectedFolderId="classifiers"
          />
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
