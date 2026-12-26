import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import { act, type ReactNode, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NoteLinkedFrom,
  useNoteConnections,
} from "@/components/notes/note-linked-from";
import {
  NoteLinkPicker,
  type NoteLinkPickerSession,
} from "@/components/shared/note-link-picker";
import { TiptapEditor } from "@/components/shared/tiptap-editor";
import type { NoteConnections } from "@/features/notes/types";
import { testDocument } from "@/test/document";

const fetchNoteConnections = vi.hoisted(() => vi.fn());
const fetchSearchData = vi.hoisted(() => vi.fn());

vi.mock("@/lib/read-api/documents", () => ({ fetchNoteConnections }));
vi.mock("@/lib/read-api/search", () => ({ fetchSearchData }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const LINKED_CONTENT =
  '<p><a data-note-id="n1" data-note-link="" href="/notes/n1">Old title</a></p>';

function LinkedFrom() {
  return <NoteLinkedFrom connections={useNoteConnections("n1")} />;
}

function RetitledEditor({ title }: Readonly<{ title: string }>) {
  const [editor, setEditor] = useState<Editor | null>(null);
  useEffect(() => {
    editor?.view.dispatch(
      editor.state.tr.setDocAttribute("documentTitle", title),
    );
  }, [editor, title]);
  return (
    <TiptapEditor
      value={testDocument(LINKED_CONTENT)}
      onChange={() => {}}
      onEditorReady={setEditor}
    />
  );
}

describe("note links", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function render(ui: ReactNode) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
      );
    });
  }

  async function settle(ms = 0) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  describe("linked from", () => {
    it("lists backlinks at their current location", async () => {
      fetchNoteConnections.mockResolvedValue({
        backlinks: [{ id: "n2", title: "Source", folderId: "s1" }],
        outgoing: [],
        missingIds: [],
      } satisfies NoteConnections);

      await render(<LinkedFrom />);
      await settle();

      const link = container.querySelector("a");
      expect(link?.textContent).toBe("Source");
      expect(link?.getAttribute("href")).toBe("/folders/s1/documents/notes/n2");
    });

    it("stays out of the way without backlinks", async () => {
      fetchNoteConnections.mockResolvedValue({
        backlinks: [],
        outgoing: [],
        missingIds: [],
      } satisfies NoteConnections);

      await render(<LinkedFrom />);
      await settle();

      expect(container.textContent).toBe("");
    });

    it("offers a retry after a failed load", async () => {
      fetchNoteConnections.mockRejectedValueOnce(new Error("offline"));
      fetchNoteConnections.mockResolvedValue({
        backlinks: [{ id: "n2", title: "Source", folderId: "s1" }],
        outgoing: [],
        missingIds: [],
      } satisfies NoteConnections);

      await render(<LinkedFrom />);
      await settle();
      expect(container.textContent).toContain("Couldn't load linked notes");

      await act(async () => container.querySelector("button")?.click());
      await settle();

      expect(container.textContent).toContain("Source");
    });
  });

  describe("editor transactions", () => {
    it("can run from a React effect without flushSync errors", async () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      await render(<RetitledEditor title="First" />);
      await settle(20);
      await render(<RetitledEditor title="Second" />);
      await settle(20);

      const messages = consoleError.mock.calls.map((call) => String(call[0]));
      consoleError.mockRestore();
      expect(messages.filter((text) => text.includes("flushSync"))).toEqual([]);
    });
  });

  describe("link chips", () => {
    const navigate = vi.fn();

    function renderEditorUi(targets: NoteConnections | null) {
      return render(
        <TiptapEditor
          value={testDocument(LINKED_CONTENT)}
          onChange={() => {}}
          noteLinks={{ sourceNoteId: "source", targets, navigate }}
        />,
      );
    }

    async function renderEditor(targets: NoteConnections | null) {
      await renderEditorUi(targets);
      await settle(20);
    }

    function chip() {
      return container.querySelector<HTMLAnchorElement>(
        '.tiptap a[href="/notes/n1"]',
      );
    }

    it("update when the target is renamed, and navigate in the app on click", async () => {
      await renderEditor(null);
      expect(chip()?.textContent).toBe("Old title");

      await renderEditor({
        backlinks: [],
        outgoing: [{ id: "n1", title: "Renamed", folderId: "s1" }],
        missingIds: [],
      });
      expect(chip()?.textContent).toBe("Renamed");

      await act(async () => chip()?.click());
      expect(navigate).toHaveBeenCalledWith("/notes/n1");
    });

    it("show the target's current title and stable link", async () => {
      await renderEditor({
        backlinks: [],
        outgoing: [{ id: "n1", title: "New title", folderId: "s1" }],
        missingIds: [],
      });

      const link = container.querySelector<HTMLAnchorElement>(
        '.tiptap a[href="/notes/n1"]',
      );
      expect(link?.textContent).toBe("New title");
    });

    it("fall back to the saved title before targets load", async () => {
      await renderEditor(null);

      expect(container.textContent).toContain("Old title");
    });

    it("show a missing target without a link", async () => {
      await renderEditor({ backlinks: [], outgoing: [], missingIds: ["n1"] });

      expect(container.textContent).toContain("Old title");
      expect(container.querySelector('.tiptap a[href="/notes/n1"]')).toBeNull();
    });
  });

  describe("picker", () => {
    const keyHandlerRef: {
      current: ((event: KeyboardEvent) => boolean) | null;
    } = { current: null };
    const choose = vi.fn();
    const onDismiss = vi.fn();
    const unmount = vi.fn();
    const mount = vi.fn(() => unmount);
    let editorElement: HTMLDivElement;

    beforeEach(() => {
      editorElement = document.createElement("div");
      document.body.appendChild(editorElement);
    });

    afterEach(() => {
      act(() => root.render(null));
      editorElement.remove();
    });

    function renderPicker(query: string) {
      const session: NoteLinkPickerSession = {
        query,
        mount,
        choose,
        editorElement,
      };
      return render(
        <NoteLinkPicker
          session={session}
          currentNoteId="current"
          keyHandlerRef={keyHandlerRef}
          onDismiss={onDismiss}
        />,
      );
    }

    function press(key: string) {
      let handled = false;
      act(() => {
        handled =
          keyHandlerRef.current?.(new KeyboardEvent("keydown", { key })) ??
          false;
      });
      return handled;
    }

    function listbox() {
      return document.body.querySelector<HTMLElement>('[role="listbox"]');
    }

    function options() {
      return Array.from(
        document.body.querySelectorAll<HTMLElement>('[role="option"]'),
      );
    }

    it("searches notes, leaving out the current one, and picks by keyboard", async () => {
      fetchSearchData.mockResolvedValue({
        notes: [
          { id: "current", title: "Current", folderName: "Bio" },
          { id: "a", title: "Alpha", folderName: "Bio" },
          { id: "b", title: "Beta", folderName: "Bio" },
        ],
        files: [],
        flashcards: [],
      });

      await renderPicker("note");
      await settle(250);

      expect(options().map((option) => option.textContent)).toEqual([
        "AlphaBio",
        "BetaBio",
      ]);

      expect(press("ArrowDown")).toBe(true);
      expect(press("Enter")).toBe(true);
      expect(choose).toHaveBeenCalledWith({ noteId: "b", label: "Beta" });
    });

    it("mounts through the suggestion helper and cleans up on close", async () => {
      await renderPicker("");

      const list = listbox();
      expect(list).not.toBeNull();
      expect(mount).toHaveBeenCalledTimes(1);
      expect(mount).toHaveBeenCalledWith(list);
      expect(unmount).not.toHaveBeenCalled();

      await act(async () => root.render(null));
      expect(unmount).toHaveBeenCalledTimes(1);
    });

    it("connects the editor with ARIA attributes, scrolls the active note into view, and cleans up", async () => {
      fetchSearchData.mockResolvedValue({
        notes: [
          { id: "a", title: "Alpha", folderName: "Bio" },
          { id: "b", title: "Beta", folderName: "Bio" },
          { id: "c", title: "Gamma", folderName: "Bio" },
        ],
        files: [],
        flashcards: [],
      });

      await renderPicker("note");
      await settle(250);

      const list = listbox();
      const items = options();
      expect(list?.id).toBeTruthy();
      expect(editorElement.getAttribute("aria-controls")).toBe(list?.id);
      expect(editorElement.getAttribute("aria-activedescendant")).toBe(
        items[0]?.id,
      );

      const scrollSecond = vi.fn();
      const scrollThird = vi.fn();
      items[1].scrollIntoView = scrollSecond;
      items[2].scrollIntoView = scrollThird;

      expect(press("ArrowDown")).toBe(true);
      expect(editorElement.getAttribute("aria-activedescendant")).toBe(
        items[1]?.id,
      );
      expect(scrollSecond).toHaveBeenCalledWith({ block: "nearest" });

      expect(press("ArrowDown")).toBe(true);
      expect(editorElement.getAttribute("aria-activedescendant")).toBe(
        items[2]?.id,
      );
      expect(scrollThird).toHaveBeenCalledWith({ block: "nearest" });

      expect(press("Tab")).toBe(true);
      expect(choose).toHaveBeenCalledWith({ noteId: "c", label: "Gamma" });

      await act(async () => root.render(null));
      expect(editorElement.getAttribute("aria-controls")).toBeNull();
      expect(editorElement.getAttribute("aria-activedescendant")).toBeNull();
    });

    it("waits for the search minimum and leaves Enter to the editor", async () => {
      await renderPicker("");
      await settle(250);

      expect(fetchSearchData).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Type to find a note");
      expect(editorElement.getAttribute("aria-controls")).toBe(listbox()?.id);
      expect(editorElement.getAttribute("aria-activedescendant")).toBeNull();
      expect(press("Enter")).toBe(false);
    });

    it("reports a failed search and closes on Escape", async () => {
      fetchSearchData.mockRejectedValue(new Error("offline"));

      await renderPicker("note");
      await settle(250);

      expect(document.body.textContent).toContain("Couldn't search notes");
      expect(editorElement.getAttribute("aria-activedescendant")).toBeNull();
      expect(press("Escape")).toBe(true);
      expect(onDismiss).toHaveBeenCalled();
    });
  });
});
