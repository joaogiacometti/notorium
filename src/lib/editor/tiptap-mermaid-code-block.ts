import type { Editor } from "@tiptap/core";
import CodeBlockLowlight, {
  type CodeBlockLowlightOptions,
} from "@tiptap/extension-code-block-lowlight";
import { DOMSerializer, type Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
} from "@tiptap/pm/state";
import {
  Decoration,
  DecorationSet,
  type NodeView,
  type ViewMutationRecord,
} from "@tiptap/pm/view";
import {
  type MermaidFailure,
  MermaidRenderError,
  renderMermaidDiagram,
} from "@/lib/editor/mermaid-render";

const MERMAID_LANGUAGE = "mermaid";
const FAILURE_MESSAGES: Record<MermaidFailure, string> = {
  syntax:
    "Couldn't draw this diagram. Check the Mermaid syntax in the code block.",
  math: "Couldn't draw this diagram. Math formulas aren't supported inside diagrams.",
  "outside-content":
    "Couldn't draw this diagram. Diagrams can't load outside images or styles.",
  load: "Couldn't load the diagram renderer. Check your connection and reload the page.",
};

export interface MermaidCodeBlockOptions {
  /**
   * Show source and drawing together. Proposal previews need this because
   * their change highlights live in the source.
   */
  keepDiagramSource: boolean;
}

const editingKey = new PluginKey("mermaidEditing");

function isMermaid(node: ProseMirrorNode) {
  return node.attrs.language === MERMAID_LANGUAGE;
}

/** The Mermaid block holding the selection, if any. */
function editedBlock(state: EditorState) {
  const { selection } = state;
  if (selection instanceof NodeSelection)
    return isMermaid(selection.node)
      ? { from: selection.from, node: selection.node }
      : null;
  const { $from, $to } = selection;
  if ($from.depth === 0 || $from.parent !== $to.parent) return null;
  return isMermaid($from.parent)
    ? { from: $from.before(), node: $from.parent }
    : null;
}

/**
 * Marks the Mermaid block being edited so its view swaps the drawing for the
 * source. Tiptap's focus events set `isFocused` and dispatch on focus/blur,
 * so the decorations follow focus too.
 */
function mermaidEditingPlugin(editor: Editor) {
  return new Plugin({
    key: editingKey,
    props: {
      decorations(state) {
        if (!editor.isEditable || !editor.isFocused) return null;
        const block = editedBlock(state);
        if (!block) return null;
        return DecorationSet.create(state.doc, [
          Decoration.node(
            block.from,
            block.from + block.node.nodeSize,
            {},
            { mermaidEditing: true },
          ),
        ]);
      },
    },
  });
}

function isEditing(decorations: readonly Decoration[]) {
  return decorations.some((decoration) =>
    Boolean(decoration.spec.mermaidEditing),
  );
}

/** What the app theme colors depend on: the theme classes on <html>. */
function themeKey() {
  return document.documentElement.className;
}

function renderCodeBlock(node: ProseMirrorNode) {
  const spec = node.type.spec.toDOM?.(node);
  if (!spec) throw new Error("Code blocks must define toDOM.");
  const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec);
  if (!contentDOM) throw new Error("Code blocks must render a content hole.");
  return { dom: dom as HTMLElement, contentDOM: contentDOM as HTMLElement };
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
function mermaidView(
  initial: ProseMirrorNode,
  editor: Editor,
  getPos: () => number | undefined,
  decorations: readonly Decoration[],
  { keepDiagramSource }: MermaidCodeBlockOptions,
): NodeView {
  const { dom: pre, contentDOM } = renderCodeBlock(initial);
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
  dom.append(pre, diagram, error);

  let node = initial;
  let source = initial.textContent;
  let drawn = false;
  let editing = isEditing(decorations);
  // The drawing is hidden while its source is edited, so redraws wait.
  let stale = false;
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const layout = () => {
    const showDrawing = drawn && (keepDiagramSource || !editing);
    diagram.hidden = !showDrawing;
    pre.classList.toggle("sr-only", showDrawing && !keepDiagramSource);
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
    dom,
    contentDOM,
    update(next, nextDecorations) {
      if (next.type !== initial.type || !isMermaid(next)) return false;
      node = next;
      editing = isEditing(nextDecorations);
      if (next.textContent !== source) {
        source = next.textContent;
        // The old drawing no longer matches; show the source until it redraws.
        drawn = false;
        requestDraw();
      } else if (stale) requestDraw();
      layout();
      return true;
    },
    // Diagram and status DOM belong to this view, not the document.
    ignoreMutation: (mutation: ViewMutationRecord) =>
      mutation.type !== "selection" && !contentDOM.contains(mutation.target),
    destroy() {
      latest += 1;
      clearTimeout(timer);
      themeObserver.disconnect();
    },
  };
}

/** Code blocks that also draw Mermaid diagrams for the `mermaid` language. */
export const MermaidCodeBlock = CodeBlockLowlight.extend<
  CodeBlockLowlightOptions & MermaidCodeBlockOptions
>({
  addOptions() {
    return {
      ...(this.parent?.() as CodeBlockLowlightOptions),
      keepDiagramSource: false,
    };
  },

  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), mermaidEditingPlugin(this.editor)];
  },

  addNodeView() {
    return ({ node, editor, getPos, decorations }) =>
      isMermaid(node)
        ? mermaidView(node, editor, getPos, decorations, this.options)
        : // ProseMirror renders a view without DOM from the node's own toDOM,
          // so other languages keep the plain code block.
          (null as unknown as NodeView);
  },
});
