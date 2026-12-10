import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { NoDocumentOpen } from "@/components/documents/no-document-open";
import { GlobalSearchProvider } from "@/components/shared/global-search-context";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function button(container: HTMLElement, label: string) {
  const match = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent?.startsWith(label),
  );
  if (!match) throw new Error(`No "${label}" button`);
  return match;
}

describe("NoDocumentOpen", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("opens search, the assistant, and each create dialog", async () => {
    const openSearch = vi.fn();
    const openCreate = vi.fn();
    const setAssistantOpen = vi.fn();

    await act(async () => {
      root.render(
        <GlobalSearchProvider value={{ openSearch, openCreate }}>
          <AssistantWorkspaceContext.Provider
            value={
              {
                setOpen: setAssistantOpen,
              } as unknown as React.ContextType<
                typeof AssistantWorkspaceContext
              >
            }
          >
            <NoDocumentOpen />
          </AssistantWorkspaceContext.Provider>
        </GlobalSearchProvider>,
      );
    });

    expect(button(container, "Search").textContent).toContain("Ctrl + k");

    await act(async () => button(container, "Search").click());
    expect(openSearch).toHaveBeenCalledOnce();

    await act(async () => button(container, "Open assistant").click());
    expect(setAssistantOpen).toHaveBeenCalledWith(true);

    for (const [label, dialog] of [
      ["Create note", "note"],
      ["Add file", "file"],
      ["Create folder", "folder"],
    ]) {
      await act(async () => button(container, label).click());
      expect(openCreate).toHaveBeenLastCalledWith(dialog);
    }
  });
});
