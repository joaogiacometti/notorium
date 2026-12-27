import { getMarkRange, InputRule, Mark } from "@tiptap/core";
import type { Node as ProseMirrorNode, ResolvedPos } from "@tiptap/pm/model";
import { Fragment, Slice } from "@tiptap/pm/model";
import {
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  CLOZE_MARK,
  clozesFromSyntax,
  isClozeNumber,
} from "@/lib/editor/cloze";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    cloze: {
      /**
       * Turn the selection, or the word at the cursor, into a blank; inside a
       * blank, turn it back into text.
       */
      toggleCloze: () => ReturnType;
    };
  }
}

interface ClozeMarkOptions {
  authoring: boolean;
  /** The highest number the card used before; new blanks come after it. */
  lastNumber: number;
}

/** The highest number a blank of the card ever had. */
const clozeKey = new PluginKey<number>("cloze");

/**
 * A blank in a cloze card's text. The mark is part of every document schema,
 * but only an `authoring` editor can make one: by command, by typing or
 * pasting `{{answer}}`, by typing `{{` over a selection, or by pasting a blank.
 */
export const ClozeMark = Mark.create<ClozeMarkOptions>({
  name: CLOZE_MARK,
  // Outside links and bold, so an answer that is partly bold is one blank.
  priority: 1001,
  // Typing next to a blank adds to the sentence, not to the answer.
  inclusive: false,

  addOptions() {
    return { authoring: false, lastNumber: 0 };
  },

  addAttributes() {
    return {
      number: {
        default: 1,
        parseHTML: (element) => Number(element.dataset.cloze),
        renderHTML: ({ number }) => ({ "data-cloze": number }),
      },
    };
  },

  parseHTML() {
    if (!this.options.authoring) return [];
    return [
      {
        tag: "span[data-cloze]",
        getAttrs: (element) =>
          isClozeNumber(Number(element.dataset.cloze)) ? null : false,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },

  addCommands() {
    return {
      toggleCloze:
        () =>
        ({ state, tr, dispatch }) => {
          const existing = clozeAround(state);
          if (existing) {
            if (dispatch) tr.removeMark(existing.from, existing.to, this.type);
            return true;
          }
          const range = answerRange(state);
          const number = newClozeNumber(state);
          if (!range || !isClozeNumber(number)) return false;
          tr.addMark(range.from, range.to, this.type.create({ number }));
          // A code block holds no marks, so there is nothing to hide there.
          return tr.docChanged;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-c": () =>
        this.options.authoring && this.editor.commands.toggleCloze(),
    };
  },

  addInputRules() {
    if (!this.options.authoring) return [];
    return [
      new InputRule({
        // Dictation and text expanders add a whole sentence at once, so the
        // braces may already be behind the cursor.
        find: /\}\}[^{}]*$/,
        handler: ({ state, range }) => {
          const { tr } = state;
          const $end = tr.doc.resolve(range.to);
          if (inOpenFormula($end)) return null;
          const [block] = clozesFromSyntax(
            [$end.parent.toJSON()],
            clozeKey.getState(state),
          );
          const content = state.schema.nodeFromJSON(block).content;
          // Unfinished syntax stays the text that was typed.
          if (content.eq($end.parent.content)) return null;
          const afterCursor = $end.end() - $end.pos;
          tr.replaceWith($end.start(), $end.end(), content);
          const cursor = Math.max(
            $end.start(),
            $end.start() + content.size - afterCursor,
          );
          tr.setSelection(TextSelection.create(tr.doc, cursor));
          tr.setStoredMarks([]);
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const { authoring, lastNumber } = this.options;
    if (!authoring) return [];
    return [
      new Plugin({
        key: clozeKey,
        state: {
          init: (_config, { doc }) =>
            Math.max(lastNumber, lastClozeNumber(doc)),
          // Never lower, so a new blank can't take over the reviews of one
          // that was just removed.
          apply: (tr, last) =>
            tr.docChanged ? Math.max(last, lastClozeNumber(tr.doc)) : last,
        },
        props: {
          transformPasted: (slice, { state }) => {
            // A code block holds no blanks, and its braces are code.
            if (state.selection.$from.parent.type.spec.code) return slice;
            const content = clozesFromSyntax(
              slice.content.toJSON() ?? [],
              clozeKey.getState(state),
            );
            return new Slice(
              Fragment.fromJSON(state.schema, content),
              slice.openStart,
              slice.openEnd,
            );
          },
          handleTextInput: ({ state, dispatch }, _from, _to, text) => {
            const surrounded = text === "{" && surroundSelection(state);
            if (!surrounded) return false;
            dispatch(surrounded);
            return true;
          },
          decorations: ({ doc }) => sharedNumberLabels(doc),
        },
      }),
    ];
  },
});

function clozeNumberOf(
  node: ProseMirrorNode | null | undefined,
): number | undefined {
  return node?.marks.find(({ type }) => type.name === CLOZE_MARK)?.attrs.number;
}

function lastClozeNumber(doc: ProseMirrorNode): number {
  let last = 0;
  doc.descendants((node) => {
    last = Math.max(last, clozeNumberOf(node) ?? 0);
  });
  return last;
}

function newClozeNumber(state: EditorState): number {
  return (clozeKey.getState(state) ?? 0) + 1;
}

/** Between `$$` and `$$`, where braces belong to LaTeX. */
function inOpenFormula($position: ResolvedPos): boolean {
  const before = $position.parent.textBetween(0, $position.parentOffset);
  return before.split("$$").length % 2 === 0;
}

/**
 * Typing `{` over a selection puts it in braces instead of replacing it, and
 * the second `{` turns it into a blank.
 */
function surroundSelection(state: EditorState): Transaction | null {
  const { from, to, empty, $from, $to } = state.selection;
  const { tr, doc } = state;
  if (empty || !$from.sameParent($to) || $from.parent.type.spec.code)
    return null;
  const braced =
    $from.parentOffset > 0 &&
    $to.parentOffset < $to.parent.content.size &&
    doc.textBetween(from - 1, from) === "{" &&
    doc.textBetween(to, to + 1) === "}";
  if (!braced) {
    tr.insertText("}", to).insertText("{", from);
    return tr.setSelection(TextSelection.create(tr.doc, from + 1, to + 1));
  }
  const answer = withoutOuterSpaces(doc, from, to);
  const number = newClozeNumber(state);
  if (!answer || !isClozeNumber(number)) return null;
  return tr
    .addMark(
      answer.from,
      answer.to,
      state.schema.marks[CLOZE_MARK].create({ number }),
    )
    .delete(to, to + 1)
    .delete(from - 1, from)
    .setSelection(TextSelection.create(tr.doc, to - 1))
    .setStoredMarks([]);
}

/** The number after each blank that shares it, so one sees what goes together. */
function sharedNumberLabels(doc: ProseMirrorNode): DecorationSet {
  const ends = new Map<number, number[]>();
  doc.descendants((node, position, parent, index) => {
    const number = clozeNumberOf(node);
    const next = parent?.maybeChild(index + 1);
    if (!number || clozeNumberOf(next) === number) return;
    const end = position + node.nodeSize;
    ends.set(number, [...(ends.get(number) ?? []), end]);
  });
  const labels = [...ends]
    .filter(([, positions]) => positions.length > 1)
    .flatMap(([number, positions]) =>
      positions.map((position, index) =>
        Decoration.widget(
          position,
          () => {
            const label = document.createElement("sup");
            label.textContent = String(number);
            label.title = "Asked together";
            return label;
          },
          { side: -1, key: `cloze-${number}-${index}` },
        ),
      ),
    );
  return DecorationSet.create(doc, labels);
}

/** The blank the cursor is in, or the selection when it touches one. */
function clozeAround(state: EditorState) {
  const { from, to, empty, $from } = state.selection;
  const type = state.schema.marks[CLOZE_MARK];
  if (empty) return getMarkRange($from, type);
  return state.doc.rangeHasMark(from, to, type) ? { from, to } : undefined;
}

/** What a new blank hides: the selection without outer spaces, or the word. */
function answerRange(state: EditorState): { from: number; to: number } | null {
  const { from, to, empty, $from } = state.selection;
  if (empty) {
    if (!$from.parent.isTextblock) return null;
    // One character per position, so offsets in the text match the document.
    const text = $from.parent.textBetween(
      0,
      $from.parent.content.size,
      undefined,
      " ",
    );
    const before = /[\p{L}\p{M}\p{N}_'’-]*$/u.exec(
      text.slice(0, $from.parentOffset),
    );
    const after = /^[\p{L}\p{M}\p{N}_'’-]*/u.exec(
      text.slice($from.parentOffset),
    );
    const word = {
      from: from - (before?.[0].length ?? 0),
      to: from + (after?.[0].length ?? 0),
    };
    return word.from < word.to ? word : null;
  }
  return withoutOuterSpaces(state.doc, from, to);
}

function withoutOuterSpaces(
  doc: ProseMirrorNode,
  from: number,
  to: number,
): { from: number; to: number } | null {
  const text = doc.textBetween(from, to, " ", "\uFFFC");
  if (!text.trim()) return null;
  return doc.resolve(from).sameParent(doc.resolve(to))
    ? {
        from: from + (text.length - text.trimStart().length),
        to: to - (text.length - text.trimEnd().length),
      }
    : { from, to };
}
