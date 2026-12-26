import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantLibraryResults } from "@/components/assistant/assistant-library-results";
import { DocumentIcon } from "@/components/documents/document-kind-icons";
import type { LibraryHit } from "@/features/assistant/library-search-contract";
import type { AssistantLibrarySearchPart } from "@/features/assistant/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const noteHit: LibraryHit = {
  kind: "note",
  id: "note-1",
  folderId: "folder-1",
  title: "Mitose",
  folderPath: "Biologia::Células",
  snippet: "...a mitose produz duas células...",
};

const input = { terms: ["mitose", "mitosis"] };

function finishedSearch(hits: LibraryHit[]): AssistantLibrarySearchPart {
  return {
    type: "tool-searchLibrary",
    toolCallId: "call-1",
    state: "output-available",
    input,
    output: { hits },
  };
}

describe("AssistantLibraryResults", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    // jsdom cannot load another document, so stop a clicked link from
    // navigating after the app's own click handling has run.
    container.addEventListener("click", (event) => event.preventDefault());
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  function render(search: AssistantLibrarySearchPart, onOpenHit?: () => void) {
    act(() => {
      root.render(
        <AssistantLibraryResults search={search} onOpenHit={onOpenHit} />,
      );
    });
  }

  it("links each hit to its page with its folder and excerpt", () => {
    const onOpenHit = vi.fn();
    render(
      finishedSearch([
        noteHit,
        {
          ...noteHit,
          kind: "flashcard",
          id: "card-1",
          title: "O que é mitose?",
        },
      ]),
      onOpenHit,
    );

    const links = [...container.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/folders/folder-1/documents/notes/note-1",
      "/flashcards/card-1",
    ]);
    expect(links[0]?.textContent).toContain("Note: Mitose");
    expect(links[0]?.textContent).toContain("Biologia › Células");
    expect(links[0]?.textContent).toContain("duas células");

    act(() => links[1]?.click());
    expect(onOpenHit).toHaveBeenCalledTimes(1);
  });

  it("shows a found note with the icon it has everywhere else", () => {
    render(finishedSearch([noteHit]));
    const hitIcon = container.querySelector("a svg")?.innerHTML;

    act(() => root.render(<DocumentIcon document={{ kind: "note" }} />));

    expect(hitIcon).toBe(container.querySelector("svg")?.innerHTML);
  });

  it("shows progress while the search runs", () => {
    render({
      type: "tool-searchLibrary",
      toolCallId: "call-1",
      state: "input-available",
      input,
    });

    expect(container.textContent).toBe("Searching your library");
  });

  it("renders nothing when nothing matched", () => {
    render(finishedSearch([]));

    expect(container.innerHTML).toBe("");
  });
});
