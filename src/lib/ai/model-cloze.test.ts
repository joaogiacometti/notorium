import { describe, expect, it } from "vitest";
import { modelClozes } from "@/lib/ai/model-cloze";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { documentToMarkdown } from "@/lib/editor/document-markdown";

/** The card's text after its blanks are read, each written with its number. */
function read(markdown: string, last?: number): string {
  const document = modelMarkdownToDocument(markdown);
  return documentToMarkdown({
    ...document,
    content: modelClozes(document.content, last),
  });
}

describe("blanks a model writes inside a formula", () => {
  it.each([
    [
      "the end",
      String.raw`Energy: $K = {{\frac{1}{2}mv^2}}$.`,
      String.raw`Energy: $K =$ {{c1::$\frac{1}{2}mv^2$}}.`,
    ],
    [
      "all of it",
      ["It is ", "{{c2::mc^2}}", ""].join("$"),
      "It is {{c2::$mc^2$}}",
    ],
    [
      "several terms",
      String.raw`$A = 2\pi {{r}}^2 + {{\frac{h}{2}}}$`,
      String.raw`$A = 2\pi$ {{c1::$r$}}$^2 +$ {{c2::$\frac{h}{2}$}}`,
    ],
  ])("splits the formula around %s", (_name, markdown, expected) => {
    expect(read(markdown)).toBe(expected);
  });

  it.each([
    String.raw`$\frac{{dy}}{{dx}}$`,
    String.raw`$x^{{2}} + \sqrt{{y}}$`,
    String.raw`$\left({{a}} + b\right)$`,
    String.raw`$\{{a}\}$`,
  ])("leaves the braces LaTeX needs: %s", (formula) => {
    expect(read(formula)).toBe(formula);
  });

  it("numbers new blanks after the card's last one", () => {
    expect(read("$K = {{x}}$", 4)).toBe("$K =$ {{c5::$x$}}");
  });
});
