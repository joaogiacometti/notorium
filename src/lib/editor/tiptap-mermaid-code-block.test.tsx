import { Editor } from "@tiptap/core";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RichTextEditPreview } from "@/components/shared/rich-text-edit-preview";
import { TiptapRenderer } from "@/components/shared/tiptap-renderer";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { documentFromMarkdown } from "@/lib/editor/document-markdown";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

// Mermaid measures text with SVG layout APIs jsdom lacks, so a named fake
// stands in: it "draws" valid sources and fails ones marked invalid/offline.
vi.mock("@/lib/editor/mermaid-render", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/editor/mermaid-render")>();
  async function fakeRenderMermaidDiagram(source: string) {
    if (source.includes("invalid"))
      throw new actual.MermaidRenderError("syntax");
    if (source.includes("offline")) throw new actual.MermaidRenderError("load");
    return `<svg data-testid="drawn">${source}</svg>`;
  }
  return { ...actual, renderMermaidDiagram: fakeRenderMermaidDiagram };
});

const CLASS_DIAGRAM = "classDiagram\n  Animal <|-- Dog";

function mermaidDocument(source: string) {
  return documentFromMarkdown(`\`\`\`mermaid\n${source}\n\`\`\``);
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderView(view: ReactNode) {
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => {
    root.render(view);
  });
  await settle();
  return { container, unmount: () => act(() => root.unmount()) };
}

function renderReadOnly(source: string) {
  return renderView(<TiptapRenderer content={mermaidDocument(source)} />);
}

// Visually replaced source keeps its text for screen readers.
function isSourceShown(container: HTMLElement) {
  return !container.querySelector("pre")?.classList.contains("sr-only");
}

function isDrawingShown(container: HTMLElement) {
  const drawn = container.querySelector('[data-testid="drawn"]');
  return Boolean(drawn) && !drawn?.closest("[hidden]");
}

function statusOf(container: HTMLElement) {
  const status = container.querySelector<HTMLElement>('[role="status"]');
  return status?.hidden ? null : status?.textContent;
}

describe("Mermaid code blocks", () => {
  it("replace the source with its diagram when reading", async () => {
    const { container, unmount } = await renderReadOnly(CLASS_DIAGRAM);

    expect(isDrawingShown(container)).toBe(true);
    expect(isSourceShown(container)).toBe(false);
    expect(container.querySelector("pre")?.textContent).toBe(CLASS_DIAGRAM);
    expect(statusOf(container)).toBeNull();
    unmount();
  });

  it.each([
    ["invalid diagram", /check the mermaid syntax/i],
    ["offline diagram", /couldn't load/i],
  ])("fall back to the source when %s can't draw", async (source, message) => {
    const { container, unmount } = await renderReadOnly(source);

    expect(isSourceShown(container)).toBe(true);
    expect(statusOf(container)).toMatch(message);
    expect(container.querySelector('[data-testid="drawn"]')).toBeNull();
    unmount();
  });

  it("keep the source visible in proposal previews, where changes are marked", async () => {
    const document = mermaidDocument(CLASS_DIAGRAM);
    const { container, unmount } = await renderView(
      <RichTextEditPreview
        original={document}
        replacement={document}
        label="Suggested changes"
      />,
    );

    expect(isDrawingShown(container)).toBe(true);
    expect(isSourceShown(container)).toBe(true);
    unmount();
  });

  it("leave other code blocks without a diagram", async () => {
    const { container, unmount } = await renderView(
      <TiptapRenderer
        content={documentFromMarkdown("```js\nconst x = 1;\n```")}
      />,
    );

    expect(container.querySelector("pre code.language-js")).not.toBeNull();
    expect(isSourceShown(container)).toBe(true);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    unmount();
  });

  describe("while editing", () => {
    let editor: Editor;
    let element: HTMLElement;

    beforeEach(async () => {
      // Focusing scrolls the cursor into view; jsdom has no Range layout.
      const empty = {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        width: 0,
        height: 0,
      };
      Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
      Range.prototype.getBoundingClientRect = () => empty as DOMRect;
      element = document.createElement("div");
      document.body.append(element);
      editor = new Editor({
        element,
        extensions: buildDocumentExtensions({ editable: true }),
        content: mermaidDocument(CLASS_DIAGRAM),
        // jsdom only focuses contenteditable elements that have a tabindex.
        editorProps: { attributes: { tabindex: "0" } },
      });
      await settle();
    });

    afterEach(() => {
      editor.destroy();
      element.remove();
      Reflect.deleteProperty(Range.prototype, "getClientRects");
      Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    });

    // Tiptap moves focus in an animation frame, and the redraw it triggers
    // runs on a zero-delay timer. Waiting for that frame (not a fixed delay,
    // which a busy run can outlast) and then for timers queued in it keeps
    // the order deterministic.
    async function nextFrame() {
      await act(async () => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => setTimeout(resolve, 0)),
        );
      });
    }

    async function clickDrawing() {
      editor.view.dom
        .querySelector('[aria-hidden="true"]')
        ?.dispatchEvent(
          new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
        );
      await nextFrame();
    }

    it("show the diagram until it is clicked, then only the source", async () => {
      const dom = editor.view.dom;
      expect(isDrawingShown(dom)).toBe(true);
      expect(isSourceShown(dom)).toBe(false);

      await clickDrawing();

      expect(isSourceShown(dom)).toBe(true);
      expect(isDrawingShown(dom)).toBe(false);
    });

    it("draw the edited source again once the cursor leaves", async () => {
      await clickDrawing();
      editor.commands.insertContent("\n  Animal <|-- Cat");
      editor.commands.blur();
      await nextFrame();

      const dom = editor.view.dom;
      expect(isDrawingShown(dom)).toBe(true);
      expect(isSourceShown(dom)).toBe(false);
      expect(dom.querySelector('[data-testid="drawn"]')?.textContent).toBe(
        `${CLASS_DIAGRAM}\n  Animal <|-- Cat`,
      );
    });

    it("explain a broken source once the cursor leaves", async () => {
      await clickDrawing();
      editor.commands.insertContent(" invalid");
      editor.commands.blur();
      await nextFrame();

      const dom = editor.view.dom;
      expect(statusOf(dom)).toMatch(/check the mermaid syntax/i);
      expect(isSourceShown(dom)).toBe(true);
      expect(isDrawingShown(dom)).toBe(false);
    });
  });
});
