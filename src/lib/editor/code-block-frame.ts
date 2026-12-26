import type { Editor } from "@tiptap/core";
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
  type ViewMutationRecord,
} from "@tiptap/pm/view";
import { MERMAID_LANGUAGE } from "@/lib/editor/code-languages";

/** What a code block's header shows and can do. */
export interface CodeBlockHeaderProps {
  language: string;
  /** Read-only documents show the language without a way to change it. */
  editable: boolean;
  /** Whether the cursor is in the block; it stays so while picking. */
  active: boolean;
  /** Whether the language list is open. */
  picking: boolean;
  getCode: () => string;
  onPickingChange: (picking: boolean, refocus: boolean) => void;
  onSelectLanguage: (id: string) => void;
}

/**
 * Draws the header row of a code block. The caller supplies it, so the
 * document schema stays free of React.
 */
export type RenderCodeBlockHeader = (
  editor: Editor,
  props: CodeBlockHeaderProps,
) => {
  element: HTMLElement;
  update: (
    props: Pick<CodeBlockHeaderProps, "language" | "active" | "picking">,
  ) => void;
  destroy: () => void;
};

const pickingKey = new PluginKey<boolean>("codeLanguagePicking");

export function isMermaid(node: ProseMirrorNode) {
  return node.attrs.language === MERMAID_LANGUAGE;
}

/** The code block holding the whole selection, if any. */
function selectedBlock({ selection }: EditorState) {
  if (selection instanceof NodeSelection)
    return selection.node.type.name === "codeBlock"
      ? { from: selection.from, node: selection.node }
      : null;
  const { $from, $to } = selection;
  if ($from.parent !== $to.parent) return null;
  return $from.parent.type.name === "codeBlock"
    ? { from: $from.before(), node: $from.parent }
    : null;
}

/**
 * Marks the code block being edited, which offers its controls and, for
 * Mermaid, shows the source instead of the drawing. Tiptap's focus events set
 * `isFocused` and dispatch on focus/blur, so the decorations follow focus too.
 * Picking a language moves focus to the list's search, so it counts as editing.
 */
export function activeCodeBlockPlugin(editor: Editor) {
  return new Plugin({
    key: pickingKey,
    state: {
      init: () => false,
      // Changes elsewhere, such as a finished upload, leave the list open.
      apply: (tr, picking, _previous, state) =>
        tr.getMeta(pickingKey) ??
        (picking && !tr.selectionSet && selectedBlock(state) !== null),
    },
    props: {
      // Styles treat the field as focused while the list holds its focus.
      attributes: (state): Record<string, string> =>
        pickingKey.getState(state) ? { class: "picking-code-language" } : {},
      decorations(state) {
        const picking = pickingKey.getState(state) ?? false;
        if (!editor.isEditable || !(editor.isFocused || picking)) return null;
        const block = selectedBlock(state);
        if (!block) return null;
        return DecorationSet.create(state.doc, [
          Decoration.node(
            block.from,
            block.from + block.node.nodeSize,
            {},
            { activeCodeBlock: true, picking },
          ),
        ]);
      },
    },
  });
}

/**
 * Opens the language list of the block holding the cursor. Returns whether
 * there was one.
 */
export function openLanguagePicker(editor: Editor): boolean {
  if (!editor.isEditable || !selectedBlock(editor.state)) return false;
  setPicking(editor, true);
  return true;
}

function setPicking(editor: Editor, picking: boolean) {
  editor.view.dispatch(editor.state.tr.setMeta(pickingKey, picking));
}

function readActivity(decorations: readonly Decoration[]) {
  const active = decorations.find(({ spec }) => spec.activeCodeBlock);
  return {
    active: Boolean(active),
    picking: Boolean(active?.spec.picking),
  };
}

function renderCodeBlock(node: ProseMirrorNode) {
  const spec = node.type.spec.toDOM?.(node);
  if (!spec) throw new Error("Code blocks must define toDOM.");
  const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec);
  if (!contentDOM) throw new Error("Code blocks must render a content hole.");
  return { dom: dom as HTMLElement, contentDOM: contentDOM as HTMLElement };
}

export interface CodeBlockFrameOptions {
  node: ProseMirrorNode;
  editor: Editor;
  getPos: () => number | undefined;
  decorations: readonly Decoration[];
  renderHeader: RenderCodeBlockHeader | null;
}

/**
 * A node view of the code with its header above it. The header is outside the editable
 * content, so storage, Markdown, and search see an ordinary code block.
 */
export function codeBlockFrame({
  node: initial,
  editor,
  getPos,
  decorations,
  renderHeader,
}: CodeBlockFrameOptions) {
  const { dom: pre, contentDOM } = renderCodeBlock(initial);
  pre.setAttribute("spellcheck", "false");
  let node = initial;
  let activity = readActivity(decorations);

  const selectLanguage = (language: string) => {
    const pos = getPos();
    if (pos === undefined) return;
    editor.view.focus();
    const { tr } = editor.state;
    if (language !== node.attrs.language)
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, language });
    editor.view.dispatch(tr.setMeta(pickingKey, false));
  };

  const header = renderHeader?.(editor, {
    language: node.attrs.language,
    editable: editor.isEditable,
    ...activity,
    getCode: () => node.textContent,
    onPickingChange: (picking, refocus) => {
      if (refocus) editor.view.focus();
      setPicking(editor, picking);
    },
    onSelectLanguage: selectLanguage,
  });

  let dom = pre;
  if (header) {
    dom = document.createElement("div");
    dom.className = "code-block";
    header.element.contentEditable = "false";
    // Pressing a control keeps focus in the code, so the block stays active;
    // pressing the header of another block moves the cursor there.
    header.element.addEventListener("mousedown", (event) => {
      if (!editor.isEditable) return;
      event.preventDefault();
      const pos = getPos();
      if (activity.active || pos === undefined) return;
      editor
        .chain()
        .setTextSelection(pos + 1)
        .focus()
        .run();
    });
    dom.append(header.element, pre);
  }

  return {
    dom,
    contentDOM,
    isActive: () => activity.active,
    update(next: ProseMirrorNode, nextDecorations: readonly Decoration[]) {
      // Mermaid blocks have a view of their own.
      if (isMermaid(next) !== isMermaid(initial)) return false;
      node = next;
      activity = readActivity(nextDecorations);
      header?.update({ language: node.attrs.language, ...activity });
      return true;
    },
    /** Hides the code from sight only: screen readers still read it. */
    setVisuallyHidden(hidden: boolean) {
      dom.classList.toggle("sr-only", hidden);
      if (header) header.element.hidden = hidden;
    },
    stopEvent: (event: Event) =>
      Boolean(header?.element.contains(event.target as Node | null)),
    // Everything around the code belongs to the view, not the document. What
    // changes inside `pre` is still an edit: emptying a block makes Chrome drop
    // the `code` element, and the text typed next lands beside it.
    ignoreMutation: ({ type, target }: ViewMutationRecord) =>
      type !== "selection" &&
      !contentDOM.contains(target) &&
      (type === "attributes" || !pre.contains(target)),
    destroy: () => header?.destroy(),
  };
}
