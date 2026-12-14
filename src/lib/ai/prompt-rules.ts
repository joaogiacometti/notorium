// Model text is parsed as Markdown (modelMarkdownToDocument), which reads
// dollar-delimited LaTeX rather than other math delimiters.
export const MATH_RULE =
  "Write every mathematical symbol and expression as LaTeX with $...$ inline and $$...$$ for block equations; never place an undelimited duplicate beside an equation. In chat use single backslashes in LaTeX commands. In JSON tool arguments, escape each backslash as required by JSON so the decoded string contains a literal backslash, not a tab, backspace, or other control character. Escape a literal dollar sign as \\$, as in \\$20; keep code literal. Do not use other math delimiters or introduce images.";

// Mermaid code fences render as diagrams (tiptap-mermaid-code-block).
export const DIAGRAM_RULE =
  "For a diagram, write valid Mermaid in a mermaid code fence instead of ASCII art. Mermaid labels are plain text: never put LaTeX or $ math in them.";

// Drafts are shown in this same Markdown (draftMarkdownForAssistant).
export const EDITOR_MARKDOWN_RULE =
  "Write Markdown: paragraphs, #, ##, or ### headings, **bold**, *italic*, - or 1. lists, `code`, language-tagged code fences, and tables. Write math as $...$ inline and $$...$$ on its own line for block equations. In table cells, escape | as \\|. " +
  DIAGRAM_RULE +
  " Never write HTML or images.";

/**
 * A value as JSON for a tagged prompt section, with `<` and `>` escaped so
 * quoted text cannot close the tag or pose as another section.
 *
 * @example `<material>\n${quoteForPrompt(items)}\n</material>`
 */
export function quoteForPrompt(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e");
}
