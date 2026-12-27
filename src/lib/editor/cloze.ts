import type { JSONContent } from "@tiptap/core";
import { LIMITS } from "@/lib/config/limits";
import {
  documentNodes,
  documentText,
  type RichTextDocument,
} from "@/lib/editor/document";

// Plain JSON helpers for the cloze mark, kept apart from its editor extension
// (tiptap-cloze.ts) so servers and lists can read clozes without an editor.

// A mark holds the number of the question that asks its text: blanks that
// share a number are asked together.
export const CLOZE_MARK = "cloze";

/**
 * Whether a blank may carry this number.
 *
 * @example isClozeNumber(mark.attrs?.number)
 */
export function isClozeNumber(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    Number(value) >= 1 &&
    Number(value) <= LIMITS.flashcardPartNumberMax
  );
}

function clozeNumber(node: JSONContent): number | undefined {
  return node.marks?.find(({ type }) => type === CLOZE_MARK)?.attrs?.number;
}

/** The node in blank `number`, or in none. */
function withCloze(node: JSONContent, number?: number): JSONContent {
  const { marks = [], ...rest } = node;
  const next = marks.filter(({ type }) => type !== CLOZE_MARK);
  if (number) next.push({ type: CLOZE_MARK, attrs: { number } });
  return next.length ? { ...rest, marks: next } : rest;
}

/** Rewrite each run of sibling nodes, deepest first. Code blocks hold no marks. */
function mapSiblings(
  nodes: JSONContent[],
  rewrite: (siblings: JSONContent[]) => JSONContent[],
): JSONContent[] {
  return rewrite(
    nodes.map((node) =>
      node.content && node.type !== "codeBlock"
        ? { ...node, content: mapSiblings(node.content, rewrite) }
        : node,
    ),
  );
}

function mapDocument(
  value: RichTextDocument,
  rewrite: (siblings: JSONContent[]) => JSONContent[],
): RichTextDocument {
  return { ...value, content: mapSiblings(value.content, rewrite) };
}

/** Neighbours in the same blank, e.g. one that is partly bold, as one run. */
function clozeRuns(
  children: JSONContent[],
): Array<{ number?: number; nodes: JSONContent[] }> {
  const runs: Array<{ number?: number; nodes: JSONContent[] }> = [];
  for (const node of children) {
    const number = clozeNumber(node);
    const last = runs.at(-1);
    if (last && last.number === number) last.nodes.push(node);
    else runs.push({ number, nodes: [node] });
  }
  return runs;
}

/**
 * The distinct cloze numbers in a document, lowest first.
 *
 * @example clozeNumbers(front); // [1, 2]
 */
export function clozeNumbers(value: RichTextDocument): number[] {
  const numbers = new Set<number>();
  for (const node of documentNodes(value)) {
    const number = clozeNumber(node);
    if (number) numbers.add(number);
  }
  return [...numbers].sort((a, b) => a - b);
}

/**
 * The document as cloze `number` is asked: its answer is gone, leaving
 * `blank`, and the other clozes read as plain text.
 *
 * @example clozeQuestion(front, 1); // "The capital of France is ?."
 */
export function clozeQuestion(
  value: RichTextDocument,
  number: number,
  blank = "?",
): RichTextDocument {
  return mapDocument(value, (siblings) =>
    clozeRuns(siblings).flatMap((run) =>
      run.number === number
        ? [withCloze({ type: "text", text: blank }, number)]
        : run.nodes.map((node) => withCloze(node)),
    ),
  );
}

/**
 * The document with cloze `number` filled in: only that answer keeps its mark.
 *
 * @example clozeAnswer(front, 1);
 */
export function clozeAnswer(
  value: RichTextDocument,
  number: number,
): RichTextDocument {
  return mapDocument(value, (siblings) =>
    siblings.map((node) =>
      clozeNumber(node) === number ? node : withCloze(node),
    ),
  );
}

/** The document with every cloze turned back into plain text. */
export function withoutClozes(value: RichTextDocument): RichTextDocument {
  return mapDocument(value, (siblings) =>
    siblings.map((node) => withCloze(node)),
  );
}

/**
 * Write each cloze as `{{c1::answer}}`, for places that only carry text:
 * Markdown, the clipboard, and the assistant. The number, as in Anki, keeps
 * every blank with its own question when the text comes back.
 *
 * @example clozesToSyntax(front); // "Paris" marked 1 becomes "{{c1::Paris}}"
 */
export function clozesToSyntax(value: RichTextDocument): RichTextDocument {
  return mapDocument(value, (siblings) =>
    clozeRuns(siblings).flatMap(({ number, nodes }) =>
      number
        ? [
            { type: "text", text: `{{c${number}::` },
            ...nodes.map((node) => withCloze(node)),
            { type: "text", text: "}}" },
          ]
        : nodes,
    ),
  );
}

/**
 * Read `{{answer}}` into cloze marks, each a question of its own, and
 * `{{c1::answer}}` into the blank it numbers. The answer may hold bold text,
 * formulas, or inline code. Unfinished syntax stays text. Takes any nodes, so
 * a paste converts like a document. New blanks are numbered after `last`, the
 * highest number in use around these nodes.
 *
 * @example clozesFromSyntax(documentFromMarkdown("{{Paris}} is a city").content);
 */
export function clozesFromSyntax(
  nodes: JSONContent[],
  last = 0,
): JSONContent[] {
  let next = last;
  mapSiblings(nodes, (siblings) => {
    for (const { opens, node } of siblings.flatMap(clozeTokens))
      if (opens !== "new")
        next = Math.max(next, opens ?? clozeNumber(node) ?? 0);
    return siblings;
  });
  return mapSiblings(nodes, (siblings) => {
    const tokens = siblings.flatMap(clozeTokens);
    const result: JSONContent[] = [];
    for (let index = 0; index < tokens.length; index++) {
      const { opens, node } = tokens[index];
      const end = opens
        ? tokens.findIndex(
            (token, later) => later > index && (token.closes || token.opens),
          )
        : -1;
      const number = opens === "new" ? next + 1 : opens;
      const answer = tokens[end]?.closes ? tokens.slice(index + 1, end) : [];
      const hasAnswer = answer.some(
        ({ node }) => node.type !== "text" || Boolean(node.text?.trim()),
      );
      if (isClozeNumber(number) && hasAnswer) {
        next = Math.max(next, number);
        result.push(...answer.map((token) => withCloze(token.node, number)));
        index = end;
      } else result.push(node);
    }
    return result;
  });
}

/**
 * Whether `clozesFromSyntax` left braces meant as a blank: never closed,
 * around a block equation, or numbered inside a formula. Code may hold any.
 *
 * @example hasUnreadClozes(card.front)
 */
export function hasUnreadClozes(value: RichTextDocument): boolean {
  let unread = false;
  mapDocument(value, (siblings) => {
    unread ||= siblings.some(
      (node) =>
        /\{\{c\d+::/.test(node.attrs?.latex ?? "") ||
        clozeTokens(node).some(({ opens, closes }) => opens || closes),
    );
    return siblings;
  });
  return unread;
}

interface ClozeToken {
  node: JSONContent;
  /** The number of the cloze this text starts, or a new one. */
  opens?: number | "new";
  closes?: boolean;
}

// A typed `$$formula$$` is matched first, so the braces of its LaTeX stay in it.
const CLOZE_BRACES = /\$\$[^$]+\$\$|\{\{(?:c([1-9]\d{0,2})::)?|\}\}/g;

/** Split a text node around cloze braces; code and formulas stay whole. */
function clozeTokens(node: JSONContent): ClozeToken[] {
  if (!node.text || node.marks?.some(({ type }) => type === "code"))
    return [{ node }];
  const tokens: ClozeToken[] = [];
  let cursor = 0;
  const pushText = (end: number) => {
    const text = node.text?.slice(cursor, end);
    if (text) tokens.push({ node: { ...node, text } });
  };
  for (const { 0: text, 1: digits, index } of node.text.matchAll(
    CLOZE_BRACES,
  )) {
    pushText(index);
    const brace = { node: { ...node, text } };
    if (text.startsWith("$$")) tokens.push(brace);
    else if (text === "}}") tokens.push({ ...brace, closes: true });
    else tokens.push({ ...brace, opens: digits ? Number(digits) : "new" });
    cursor = index + text.length;
  }
  pushText(node.text.length);
  return tokens;
}

/**
 * Every text that cloze `number` hides, in reading order.
 *
 * @example clozeAnswers(front, 1); // ["Paris"]
 */
export function clozeAnswers(
  value: RichTextDocument,
  number: number,
): string[] {
  const answers: string[] = [];
  mapDocument(value, (siblings) => {
    for (const run of clozeRuns(siblings))
      if (run.number === number)
        answers.push(documentText({ ...value, content: run.nodes }));
    return siblings;
  });
  return answers;
}
