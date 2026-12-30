import { type AnyExtension, Extension } from "@tiptap/core";
import { Code } from "@tiptap/extension-code";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import { OrderedList, TaskItem, TaskList } from "@tiptap/extension-list";
import { DOMSerializer } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import type { RenderCodeBlockHeader } from "@/lib/editor/code-block-frame";
import { PLAIN_TEXT_LANGUAGE } from "@/lib/editor/code-languages";
import { ClozeMark } from "@/lib/editor/tiptap-cloze";
import { CodeBlock } from "@/lib/editor/tiptap-code-block";
import { tiptapLowlight } from "@/lib/editor/tiptap-lowlight";
import type { MathExtensionOptions } from "@/lib/editor/tiptap-math-extensions";
import { buildMathExtensions } from "@/lib/editor/tiptap-math-extensions";
import { NoteLink } from "@/lib/editor/tiptap-note-link";
import { buildTableExtensions } from "@/lib/editor/tiptap-table-extensions";

// Markdown ordered lists are numeric only, as in CommonMark. Tiptap's own
// tokenizer also reads letters and roman numerals, so prose like "A. Lincoln"
// or an answer like "B) $6$" would become a list. A no-op tokenizer falls
// back to the standard list tokens, whose items parse like bullet items. The
// schema is unchanged.
const CommonMarkOrderedList = OrderedList.extend({
  markdownTokenizer: {
    name: "orderedList",
    level: "block",
    start: () => -1,
    tokenize: () => undefined,
  },
  parseMarkdown: (token, helpers) => {
    if (token.type !== "list" || !token.ordered) return [];
    return {
      type: "orderedList",
      ...(token.start > 1 ? { attrs: { start: token.start } } : {}),
      content: helpers.parseChildren(token.items ?? []),
    };
  },
});

// Tiptap's inline code refuses every other mark; a blank may still hide code.
const InlineCode = Code.extend({
  excludes: "bold italic strike underline link highlight",
});

// Turns off browser spell checking on inline code while editing. Using a mark
// view keeps `spellcheck="false"` out of saved documents, Markdown, and copied
// HTML.
const InlineCodeNoSpellcheck = Extension.create({
  name: "inlineCodeNoSpellcheck",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("inlineCodeNoSpellcheck"),
        props: {
          markViews: {
            code(mark, _view, inline) {
              const spec = mark.type.spec.toDOM?.(mark, inline);
              if (!spec) throw new Error("Code marks must define toDOM.");
              const { dom, contentDOM } = DOMSerializer.renderSpec(
                document,
                spec,
              );
              dom.setAttribute("spellcheck", "false");
              return { dom, contentDOM };
            },
          },
        },
      }),
    ];
  },
});

/** Heading levels the document schema accepts. */
export const HEADING_LEVELS = [1, 2, 3] as const;

/** Shared supported document schema for editor, validation and rendering. */
export function buildDocumentExtensions(
  options: {
    editable?: boolean;
    math?: MathExtensionOptions;
    noteLink?: AnyExtension;
    /**
     * Replaces how images render in read-only documents; the schema stays the
     * shared image node. Its node view replaces the editor's resize handles,
     * so editable callers must not pass it.
     */
    image?: typeof Image;
    keepDiagramSource?: boolean;
    /**
     * Lets the author make blanks, numbered after `lastNumber`; elsewhere
     * pasted ones become plain text.
     */
    cloze?: { lastNumber: number };
    /** Draws the language and controls above each code block. */
    codeBlockHeader?: RenderCodeBlockHeader;
  } = {},
) {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      code: false,
      codeBlock: false,
      dropcursor: { color: "var(--primary)", width: 2 },
      orderedList: false,
      trailingNode: options.editable ? {} : false,
      link: {
        autolink: true,
        openOnClick: true,
        linkOnPaste: true,
        enableClickSelection: true,
      },
    }),
    CodeBlock.configure({
      defaultLanguage: PLAIN_TEXT_LANGUAGE,
      enableTabIndentation: Boolean(options.editable),
      lowlight: tiptapLowlight,
      keepDiagramSource: Boolean(options.keepDiagramSource),
      renderHeader: options.codeBlockHeader ?? null,
    }),
    InlineCode,
    Highlight,
    ClozeMark.configure({
      authoring: Boolean(options.cloze),
      lastNumber: options.cloze?.lastNumber ?? 0,
    }),
    (options.image ?? Image).configure({
      allowBase64: false,
      resize: options.editable
        ? {
            enabled: true,
            directions: ["left", "right"],
            minWidth: 120,
            minHeight: 80,
            alwaysPreserveAspectRatio: true,
          }
        : false,
    }),
    CommonMarkOrderedList,
    TaskList,
    TaskItem.configure({ nested: true }),
    ...buildTableExtensions(),
    ...buildMathExtensions(options.math),
    options.noteLink ?? NoteLink,
    ...(options.editable ? [InlineCodeNoSpellcheck] : []),
  ];
}
