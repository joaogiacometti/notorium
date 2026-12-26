// Dollar-delimited LaTeX in plain text: `$...$` inline and `$$...$$` block.
// Every surface that reads or writes delimited math in text goes through here.

/**
 * Inline `$...$` math: the delimiters must touch the formula (no inner spaces),
 * the opening `$` cannot follow `$` or a letter (keeping `US$20` / `R$10` text),
 * and the closing `$` cannot precede `$` or a digit (keeping `$20-$30` text).
 */
export const INLINE_DOLLAR_MATH_RE =
  /(?<![$\p{L}])\$(?!\s)([^$\n]*[^$\s])\$(?![$\d])/gu;

/** `$$...$$` (block) is tried before `$...$` (inline) via alternation order. */
export const MATH_MARKER_RE = new RegExp(
  `\\$\\$([\\s\\S]+?)\\$\\$|${INLINE_DOLLAR_MATH_RE.source}`,
  "gu",
);
// Models often double-escape LaTeX inside JSON tool input, so `\frac` arrives
// as `\\frac`. A real `\\` line break is never followed by a command name.
const OVER_ESCAPED_COMMAND_RE = /\\\\(?=[A-Za-z])/g;

// JSON decodes an unescaped command prefix as a control character. Repair only
// recognized commands, inside math; never reinterpret ordinary prose or code.
const JSON_COMMAND_PREFIXES = new Map([
  ["\b", "b"],
  ["\f", "f"],
  ["\t", "t"],
  ["\r", "r"],
  ["\n", "n"],
]);
const RECOVERABLE_COMMANDS = new Set([
  "beta",
  "bar",
  "begin",
  "boldsymbol",
  "frac",
  "times",
  "text",
  "theta",
  "tan",
  "right",
  "rightarrow",
  "rho",
  "nabla",
  "nu",
  "neq",
]);

export type DollarMathSegment =
  | { kind: "text"; text: string }
  | { kind: "math"; latex: string; display: boolean };

/**
 * Split text into literal runs and math runs. A paired delimiter explicitly
 * marks math, including numeric answers; empty or unmatched delimiters stay text.
 *
 * @example
 * splitDollarMath("Area: $A = bh$"); // [{kind:"text",text:"Area: "}, {kind:"math",latex:"A = bh",display:false}]
 */
export function splitDollarMath(value: string): DollarMathSegment[] {
  const segments: DollarMathSegment[] = [];
  let cursor = 0;
  for (const match of value.matchAll(MATH_MARKER_RE)) {
    const display = match[1] !== undefined;
    const latex = (match[1] ?? match[2] ?? "").trim();
    if (!latex) continue;
    if (match.index > cursor)
      segments.push({ kind: "text", text: value.slice(cursor, match.index) });
    segments.push({ kind: "math", latex, display });
    cursor = match.index + match[0].length;
  }
  if (cursor < value.length)
    segments.push({ kind: "text", text: value.slice(cursor) });
  return segments;
}

/**
 * Undo JSON double-escaping of LaTeX commands inside math runs only, leaving
 * prose and code untouched.
 *
 * @example
 * normalizeOverEscapedLatex("$\\\\frac{1}{2}$"); // "$\\frac{1}{2}$"
 */
export function normalizeOverEscapedLatex(value: string): string {
  // Inline math normally excludes newlines, but JSON-corrupted commands may
  // contain one before repair. Do not otherwise change delimiter recognition.
  return value.replace(/\$\$[\s\S]+?\$\$|\$[^$]+?\$/g, (math) => {
    return math
      .replace(OVER_ESCAPED_COMMAND_RE, "\\")
      .replace(
        /([\s\S])([A-Za-z]+)/g,
        (original, prefix: string, suffix: string) => {
          const letter = JSON_COMMAND_PREFIXES.get(prefix);
          const command = `${letter}${suffix}`;
          return letter && RECOVERABLE_COMMANDS.has(command)
            ? `\\${command}`
            : original;
        },
      );
  });
}

const BACKSLASH_BLOCK_MATH = /\\\[([\s\S]+?)\\\]/g;
const BACKSLASH_INLINE_MATH = /\\\(([\s\S]+?)\\\)/g;

/**
 * Model text with `\(…\)` and `\[…\]` math rewritten to the `$…$` and
 * `$$…$$` delimiters the app renders. Models are told to use dollars but
 * sometimes slip, and in Markdown a backslash paren is a literal paren.
 *
 * @example dollarMath("so \\(x^2\\) grows"); // "so $x^2$ grows"
 */
export function dollarMath(text: string): string {
  return text
    .replace(BACKSLASH_BLOCK_MATH, (_, math: string) => `$$${math.trim()}$$`)
    .replace(BACKSLASH_INLINE_MATH, (_, math: string) => `$${math.trim()}$`);
}
