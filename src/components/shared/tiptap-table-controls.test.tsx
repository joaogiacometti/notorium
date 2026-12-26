import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/core";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TiptapEditor } from "@/components/shared/tiptap-editor";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const TABLE_CONTENT =
  "<table><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p>1</p></td><td><p>2</p></td></tr></tbody></table>";

describe("TiptapTableControls", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(document.documentElement, "clientHeight", {
      configurable: true,
      value: 800,
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    Reflect.deleteProperty(Element.prototype, "getClientRects");
    Reflect.deleteProperty(Range.prototype, "getClientRects");
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    Reflect.deleteProperty(document.documentElement, "clientWidth");
    Reflect.deleteProperty(document.documentElement, "clientHeight");
    vi.restoreAllMocks();
  });

  async function settle(ms = 20) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
  }

  it("repositions and hides when the editor scroll container scrolls", async () => {
    let editor: Editor | null = null;
    const client = new QueryClient();

    await act(async () => {
      root.render(
        <StrictMode>
          <QueryClientProvider client={client}>
            <TiptapEditor
              value={testDocument(TABLE_CONTENT)}
              onChange={() => {}}
              onEditorReady={(next) => {
                editor = next;
              }}
            />
          </QueryClientProvider>
        </StrictMode>,
      );
    });
    await settle();

    expect(editor).not.toBeNull();
    const activeEditor = editor as unknown as Editor;

    const wrapper = container.querySelector<HTMLElement>(".tiptap-wrapper");
    expect(wrapper).not.toBeNull();
    if (!wrapper) return;

    vi.spyOn(wrapper, "getBoundingClientRect").mockReturnValue(
      new DOMRect(300, 100, 800, 500),
    );
    Object.defineProperty(wrapper, "clientWidth", { value: 800 });
    Object.defineProperty(wrapper, "clientHeight", { value: 500 });

    let caretTop = 260;
    activeEditor.view.coordsAtPos = () => ({
      left: 330,
      right: 330,
      top: caretTop,
      bottom: caretTop + 20,
    });

    await act(async () => {
      activeEditor.commands.focus(4);
    });
    await settle();

    const menu = document.body.querySelector<HTMLElement>(
      '[aria-label="Add row above"]',
    )?.parentElement;
    expect(menu).not.toBeNull();
    if (!menu) return;

    Object.defineProperty(menu, "offsetWidth", { value: 250 });
    Object.defineProperty(menu, "offsetHeight", { value: 40 });
    vi.spyOn(menu, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 250, 40),
    );

    // Trigger an initial scroll with the cell in view.
    caretTop = 340;
    await act(async () => {
      wrapper.dispatchEvent(new Event("scroll"));
    });
    await settle();

    expect(menu.style.visibility).toBe("visible");
    const firstTop = Number.parseFloat(menu.style.top);

    caretTop = 420;
    await act(async () => {
      wrapper.dispatchEvent(new Event("scroll"));
    });
    await settle();

    const secondTop = Number.parseFloat(menu.style.top);
    expect(secondTop - firstTop).toBeCloseTo(80, 0);

    // Scroll the cell past the bottom of the editor wrapper: menu hides.
    caretTop = 750;
    await act(async () => {
      wrapper.dispatchEvent(new Event("scroll"));
    });
    await settle();

    expect(menu.style.visibility).toBe("hidden");
  });
});
