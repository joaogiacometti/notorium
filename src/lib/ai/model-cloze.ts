import type { JSONContent } from "@tiptap/core";
import { clozesFromSyntax } from "@/lib/editor/cloze";
import { isCompleteLatex } from "@/lib/math/katex";

/**
 * Read `{{answer}}` in model-written content as blanks, like
 * `clozesFromSyntax`. Models, like Anki users, also write the braces inside a
 * formula, but a blank hides whole formulas, so the formula is split there.
 *
 * @example modelClozes(modelMarkdownToDocument("$K = {{mv^2}}$").content); // $K =$ {{$mv^2$}}
 */
export function modelClozes(
  nodes: JSONContent[],
  last?: number,
): JSONContent[] {
  return clozesFromSyntax(splitFormulas(nodes), last);
}

function splitFormulas(nodes: JSONContent[]): JSONContent[] {
  return nodes.flatMap((node) => {
    if (node.type === "inlineMath")
      return formulaParts(node, String(node.attrs?.latex ?? ""));
    return node.content
      ? { ...node, content: splitFormulas(node.content) }
      : node;
  });
}

const OPENING_BRACES = /(?<!\\)\{\{(?:c\d+::)?/g;

function formulaParts(node: JSONContent, latex: string): JSONContent[] {
  const part = (source: string): JSONContent[] =>
    source.trim()
      ? [
          ...(/^\s/.test(source) ? [{ type: "text", text: " " }] : []),
          { ...node, attrs: { latex: source.trim() } },
          ...(/\s$/.test(source) ? [{ type: "text", text: " " }] : []),
        ]
      : [];
  for (const { 0: open, index } of latex.matchAll(OPENING_BRACES)) {
    const end = closingBraces(latex, index);
    if (end === undefined) continue;
    const before = latex.slice(0, index);
    const answer = latex.slice(index + open.length, end);
    const after = latex.slice(end + 2);
    // Double braces are LaTeX too: those of `\frac{{a}}{b}` leave a `\frac`
    // that is no formula.
    if (answer.trim() && [before, answer, after].every(isCompleteLatex))
      return [
        ...part(before),
        { type: "text", text: open },
        ...part(answer.trim()),
        { type: "text", text: "}}" },
        ...formulaParts(node, after),
      ];
  }
  return part(latex);
}

/** Where the two braces at `start` close, if they close together. */
function closingBraces(latex: string, start: number): number | undefined {
  let depth = 0;
  for (let index = start; index < latex.length; index++) {
    if (latex[index] === "\\") index++;
    else if (latex[index] === "{") depth++;
    else if (latex[index] === "}" && --depth === 1)
      return latex[index + 1] === "}" ? index : undefined;
  }
}
