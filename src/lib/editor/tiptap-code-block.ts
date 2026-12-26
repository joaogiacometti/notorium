import {
  type Attributes,
  type Editor,
  textblockTypeInputRule,
} from "@tiptap/core";
import CodeBlockLowlight, {
  type CodeBlockLowlightOptions,
} from "@tiptap/extension-code-block-lowlight";
import type { NodeType } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { NodeView } from "@tiptap/pm/view";
import {
  activeCodeBlockPlugin,
  codeBlockFrame,
  isMermaid,
  openLanguagePicker,
  type RenderCodeBlockHeader,
} from "@/lib/editor/code-block-frame";
import { codeLanguageId } from "@/lib/editor/code-languages";
import { mermaidView } from "@/lib/editor/tiptap-mermaid-code-block";

interface CodeBlockOptions {
  /**
   * Show Mermaid source and drawing together. Proposal previews need this
   * because their change highlights live in the source.
   */
  keepDiagramSource: boolean;
  /** Without one, blocks render as bare code. */
  renderHeader: RenderCodeBlockHeader | null;
}

// Tiptap's own rules accept only the letters a to z, which leaves out names
// such as `c++`, `c#`, and `objective-c`.
const FENCE_RULE = /^(?:```|~~~)([a-z0-9+#.-]*)\s$/i;

/**
 * Code copied from VS Code carries its language. Runs before Tiptap's handler,
 * which saves VS Code's own names (`typescriptreact`).
 */
function vsCodePastePlugin(editor: Editor, type: NodeType) {
  return new Plugin({
    key: new PluginKey("vsCodePaste"),
    props: {
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain");
        const source = event.clipboardData?.getData("vscode-editor-data");
        if (!text || !source || editor.isActive(type.name)) return false;
        const mode = JSON.parse(source)?.mode;
        if (!mode) return false;
        const { tr, schema } = view.state;
        const code = schema.text(text.replaceAll(/\r\n?/g, "\n"));
        tr.replaceSelectionWith(
          type.create({ language: codeLanguageId(mode) }, code),
        );
        if (tr.selection.$from.parent.type !== type)
          tr.setSelection(
            TextSelection.near(
              tr.doc.resolve(Math.max(0, tr.selection.from - 2)),
            ),
          );
        view.dispatch(tr.setMeta("paste", true));
        return true;
      },
    },
  });
}

/**
 * Code blocks with a language header, which also draw Mermaid diagrams.
 * Typed, pasted, and Markdown languages are all saved under one name.
 */
export const CodeBlock = CodeBlockLowlight.extend<
  CodeBlockLowlightOptions & CodeBlockOptions
>({
  addOptions() {
    return {
      ...(this.parent?.() as CodeBlockLowlightOptions),
      keepDiagramSource: false,
      renderHeader: null,
    };
  },

  addAttributes() {
    const { language }: Attributes = this.parent?.() ?? {};
    return {
      language: {
        ...language,
        parseHTML: (element: HTMLElement) =>
          codeLanguageId(language?.parseHTML?.(element)),
      },
    };
  },

  parseMarkdown(token, helpers) {
    const lang = codeLanguageId(token.lang);
    return this.parent?.({ ...token, lang }, helpers) ?? [];
  },

  addInputRules() {
    return [
      textblockTypeInputRule({
        find: FENCE_RULE,
        type: this.type,
        getAttributes: (match) => ({ language: codeLanguageId(match[1]) }),
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      "Alt-Enter": ({ editor }) =>
        this.options.renderHeader !== null && openLanguagePicker(editor),
    };
  },

  addProseMirrorPlugins() {
    return [
      vsCodePastePlugin(this.editor, this.type),
      ...(this.parent?.() ?? []),
      activeCodeBlockPlugin(this.editor),
    ];
  },

  addNodeView() {
    const { keepDiagramSource, renderHeader } = this.options;
    return ({ node, view, editor, getPos, decorations }) => {
      const options = { node, editor, getPos, decorations, renderHeader };
      if (isMermaid(node)) return mermaidView(options, keepDiagramSource);
      // ProseMirror renders a view without DOM from the node's own toDOM,
      // so read-only blocks without a header stay plain code. Editable blocks
      // still go through codeBlockFrame to turn off spell checking.
      return renderHeader || view.editable
        ? codeBlockFrame(options)
        : (null as unknown as NodeView);
    };
  },
});
