import { describe, expect, it } from "vitest";
import { documentSearchSnippet } from "@/lib/search/document-snippet";
import { testDocument } from "@/test/document";

const doc = testDocument(
  '<p>Alpha beta gamma <span data-type="inline-math" data-latex="\\sigma^2"></span> delta epsilon zeta</p>',
);

describe("documentSearchSnippet", () => {
  it("opens at the start when nothing matches", () => {
    expect(documentSearchSnippet(doc, "missing", 10)).toEqual({
      segments: [{ kind: "text", text: "Alpha beta" }],
      before: false,
      after: true,
    });
  });

  it("centres on a match and keeps a formula the window touches whole", () => {
    expect(documentSearchSnippet(doc, "delta", 12)).toEqual({
      segments: [
        { kind: "math", latex: "\\sigma^2" },
        { kind: "text", text: " delta eps" },
      ],
      before: true,
      after: true,
    });
  });

  it("finds a match inside a formula's LaTeX", () => {
    expect(documentSearchSnippet(doc, "sigma", 8).segments).toEqual([
      { kind: "math", latex: "\\sigma^2" },
    ]);
  });

  it("adds no ellipsis when a whole formula reaches the edge", () => {
    expect(
      documentSearchSnippet(
        testDocument(
          '<p><span data-type="inline-math" data-latex="\\frac{a}{b}"></span> = c and more text here</p>',
        ),
        "= c",
        12,
      ).before,
    ).toBe(false);
  });
});
