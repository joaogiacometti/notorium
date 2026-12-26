import { InputRule } from "@tiptap/core";
import Typography from "@tiptap/extension-typography";
import type { EditorState } from "@tiptap/pm/state";

const INLINE_DELIMITER_RE = /`|\$\$/g;

// Reads plain (non-code) text on the current line before `pos`. Hard breaks
// reset the line, and code-marked or non-text nodes insert a separator so
// adjacent `$` characters across a node boundary can't form a fake `$$`.
function uncommittedLineBefore(state: EditorState, pos: number): string {
  const $pos = state.doc.resolve(pos);
  let text = "";
  $pos.parent.nodesBetween(0, $pos.parentOffset, (node, nodePos) => {
    if (node.type.name === "hardBreak") {
      text = "";
      return;
    }
    if (
      !node.isText ||
      !node.text ||
      node.marks.some((mark) => mark.type.spec.code)
    ) {
      text += " ";
      return;
    }
    const end = Math.min(node.text.length, $pos.parentOffset - nodePos);
    text += node.text.slice(0, end);
  });
  return text;
}

function hasOpenInlineDelimiter(text: string): boolean {
  let open: string | null = null;
  for (const [delimiter] of text.matchAll(INLINE_DELIMITER_RE)) {
    if (open === null) open = delimiter;
    else if (open === delimiter) open = null;
  }
  return open !== null;
}

/**
 * Typography autocorrect that pauses while an inline math (`$$`) or inline
 * code (`` ` ``) delimiter is open on the current line, keeping formulas and
 * inline code exact as typed while preserving autocorrect in normal text.
 */
export const EditorTypography = Typography.extend({
  addInputRules() {
    const parentRules = this.parent?.() ?? [];
    return parentRules.map(
      (rule) =>
        new InputRule({
          find: rule.find,
          undoable: rule.undoable,
          handler: (props) => {
            if (
              hasOpenInlineDelimiter(
                uncommittedLineBefore(props.state, props.range.to),
              )
            ) {
              return null;
            }
            return rule.handler(props);
          },
        }),
    );
  },
});
