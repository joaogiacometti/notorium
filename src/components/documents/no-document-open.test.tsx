import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspaceContext } from "@/components/assistant/assistant-workspace-context";
import { NoDocumentOpen } from "@/components/documents/no-document-open";
import { DueCountContext } from "@/components/shared/due-count-context";
import { GlobalSearchProvider } from "@/components/shared/global-search-context";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function button(container: HTMLElement, label: string) {
  const match = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent?.trimStart().startsWith(label),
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

  it("offers the due queue and the last document together", async () => {
    await act(async () =>
      root.render(
        <DueCountContext.Provider value={3}>
          <NoDocumentOpen resumeHref="/folders/one/documents/notes/two" />
        </DueCountContext.Provider>,
      ),
    );
    expect(container.textContent).toContain("3 cards ready for review");
    expect(container.querySelector('a[href="/review"]')?.textContent).toContain(
      "Start review",
    );
    expect(
      container.querySelector('a[href="/folders/one/documents/notes/two"]')
        ?.textContent,
    ).toContain("Reopen document");
  });

  it("shows saved reviews by local day and aggregates four consecutive weeks on demand", async () => {
    const days = Array.from({ length: 28 }, (_, i) => ({
      date: `2026-04-${String(i + 1).padStart(2, "0")}`,
      reviews: i === 0 ? 7 : i === 27 ? 1 : 0,
    }));
    await act(async () => root.render(<NoDocumentOpen days={[]} />));
    await act(async () => root.render(<NoDocumentOpen days={days} />));
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "1 review over 1 day",
    );
    expect(container.querySelectorAll("ol li")).toHaveLength(7);
    await act(async () => button(container, "4 weeks").click());
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "8 reviews over 2 days",
    );
    expect(container.querySelectorAll("ol li")).toHaveLength(4);
    expect(
      container.querySelector("ol button")?.getAttribute("aria-label"),
    ).toBe("Apr 1 – Apr 7, 7 reviews");
  });

  it("opens search, the assistant, and each create dialog", async () => {
    const openSearch = vi.fn();
    const openCreate = vi.fn();
    const openComposer = vi.fn();

    await act(async () => {
      root.render(
        <GlobalSearchProvider value={{ openSearch, openCreate }}>
          <AssistantWorkspaceContext.Provider
            value={
              {
                openComposer,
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

    expect(container.querySelector('a[href="/review"]')).toBeNull();
    expect(button(container, "Search").textContent).toContain("Ctrl + k");

    await act(async () => button(container, "Search").click());
    expect(openSearch).toHaveBeenCalledOnce();

    await act(async () => button(container, "Open assistant").click());
    expect(openComposer).toHaveBeenCalledOnce();

    for (const [label, dialog] of [
      ["Create note", "note"],
      ["Add file", "file"],
      ["Create flashcard", "flashcard"],
      ["Create quiz", "quiz"],
      ["Create folder", "folder"],
    ]) {
      await act(async () => button(container, label).click());
      expect(openCreate).toHaveBeenLastCalledWith(dialog);
    }
  });
});
