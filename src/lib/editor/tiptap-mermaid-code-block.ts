import type { NodeView } from "@tiptap/pm/view";
import {
  type CodeBlockFrameOptions,
  codeBlockFrame,
} from "@/lib/editor/code-block-frame";
import {
  type MermaidFailure,
  MermaidRenderError,
  renderMermaidDiagram,
} from "@/lib/editor/mermaid-render";

const FAILURE_MESSAGES: Record<MermaidFailure, string> = {
  syntax:
    "Couldn't draw this diagram. Check the Mermaid syntax in the code block.",
  math: "Couldn't draw this diagram. Math formulas aren't supported inside diagrams.",
  "outside-content":
    "Couldn't draw this diagram. Diagrams can't load outside images or styles.",
  load: "Couldn't load the diagram renderer. Check your connection and reload the page.",
};

/** What the app theme colors depend on: the theme classes on <html>. */
function themeKey() {
  return document.documentElement.className;
}

/** The first painted background behind `element`, for diagram edge labels. */
function surfaceColor(element: HTMLElement) {
  for (
    let node: HTMLElement | null = element;
    node;
    node = node.parentElement
  ) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)")
      return color;
  }
  return "transparent";
}

/**
 * Mermaid source stays an ordinary code block, so storage, Markdown, and
 * search are unchanged. The view shows the drawing in place of the source,
 * which stays readable to screen readers, and the source while the cursor is
 * in the block or when the drawing fails.
 */
export function mermaidView(
  options: CodeBlockFrameOptions,
  keepDiagramSource: boolean,
): NodeView {
  const { node: initial, editor, getPos } = options;
  const frame = codeBlockFrame(options);
  const dom = document.createElement("div");
  dom.className = "mermaid-block";
  const diagram = document.createElement("div");
  diagram.className = "mermaid-diagram";
  diagram.contentEditable = "false";
  // Assistive tech reads the source instead; SVG text has no reading order.
  diagram.setAttribute("aria-hidden", "true");
  diagram.hidden = true;
  const error = document.createElement("p");
  error.className = "mermaid-error";
  error.contentEditable = "false";
  error.setAttribute("role", "status");
  error.hidden = true;
  dom.append(frame.dom, diagram, error);

  let node = initial;
  let source = initial.textContent;
  let drawn = false;
  let editing = frame.isActive();
  // The drawing is hidden while its source is edited, so redraws wait.
  let stale = false;
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const layout = () => {
    const showDrawing = drawn && (keepDiagramSource || !editing);
    diagram.hidden = !showDrawing;
    frame.setVisuallyHidden(showDrawing && !keepDiagramSource);
  };

  const showFailure = (message: string | null) => {
    // Rewriting an unchanged live region would re-announce it on every pause.
    if (message && error.textContent !== message) error.textContent = message;
    error.hidden = !message;
  };

  const clear = (message: string | null) => {
    drawn = false;
    diagram.replaceChildren();
    showFailure(message);
  };

  const draw = async () => {
    const request = ++latest;
    if (!source.trim()) clear(null);
    else
      try {
        const svg = await renderMermaidDiagram(source, surfaceColor(dom));
        if (request !== latest) return;
        diagram.innerHTML = svg;
        drawn = true;
        showFailure(null);
      } catch (failure) {
        if (request !== latest) return;
        clear(
          FAILURE_MESSAGES[
            failure instanceof MermaidRenderError ? failure.failure : "syntax"
          ],
        );
      }
    layout();
  };

  // A zero delay merges same-tick changes, such as streamed chat replies.
  const requestDraw = () => {
    stale = editing && !keepDiagramSource;
    if (stale) return;
    clearTimeout(timer);
    timer = setTimeout(() => void draw(), 0);
  };

  // Clicking the drawing opens its source with the cursor at the end.
  diagram.addEventListener("mousedown", (event) => {
    const pos = getPos();
    if (!editor.isEditable || pos === undefined) return;
    event.preventDefault();
    editor
      .chain()
      .focus()
      .setTextSelection(pos + 1 + node.content.size)
      .run();
  });

  // Theme switches change the app colors the drawing is painted with.
  let theme = themeKey();
  const themeObserver = new MutationObserver(() => {
    const next = themeKey();
    if (next === theme) return;
    theme = next;
    requestDraw();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  requestDraw();

  return {
    ...frame,
    dom,
    update(next, decorations) {
      if (!frame.update(next, decorations)) return false;
      node = next;
      editing = frame.isActive();
      if (next.textContent !== source) {
        source = next.textContent;
        // The old drawing no longer matches; show the source until it redraws.
        drawn = false;
        requestDraw();
      } else if (stale) requestDraw();
      layout();
      return true;
    },
    destroy() {
      latest += 1;
      clearTimeout(timer);
      themeObserver.disconnect();
      frame.destroy();
    },
  };
}
