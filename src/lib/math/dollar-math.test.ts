import { describe, expect, it } from "vitest";
import {
  dollarMath,
  normalizeOverEscapedLatex,
  splitDollarMath,
} from "@/lib/math/dollar-math";

describe("splitDollarMath", () => {
  it("separates inline and block math from text", () => {
    expect(splitDollarMath("Area: $A = bh$ and $$x^2$$")).toEqual([
      { kind: "text", text: "Area: " },
      { kind: "math", latex: "A = bh", display: false },
      { kind: "text", text: " and " },
      { kind: "math", latex: "x^2", display: true },
    ]);
  });

  it("recognizes numeric answer choices as math", () => {
    expect(splitDollarMath("$3$ / $12$ / $0,5$")).toEqual([
      { kind: "math", latex: "3", display: false },
      { kind: "text", text: " / " },
      { kind: "math", latex: "12", display: false },
      { kind: "text", text: " / " },
      { kind: "math", latex: "0,5", display: false },
    ]);
  });

  it("keeps unpaired currency, price pairs, and empty delimiters literal", () => {
    for (const text of [
      "Costs $100",
      "from $20 to $30",
      "$20-$30",
      "$5/$10",
      "US$20 and US$30",
      "$ $",
    ]) {
      expect(splitDollarMath(text)).toEqual([{ kind: "text", text }]);
    }
  });

  it("keeps a price literal beside an inline formula on the same line", () => {
    expect(splitDollarMath("costs $5 and $x$ too")).toEqual([
      { kind: "text", text: "costs $5 and " },
      { kind: "math", latex: "x", display: false },
      { kind: "text", text: " too" },
    ]);
  });
});

describe("normalizeOverEscapedLatex", () => {
  it("collapses double-escaped commands inside math only", () => {
    expect(normalizeOverEscapedLatex("a\\\\b $\\\\frac{1}{2}$")).toBe(
      "a\\\\b $\\frac{1}{2}$",
    );
  });

  it("keeps real line breaks before non-letters", () => {
    expect(normalizeOverEscapedLatex("$$a \\\\ 1$$")).toBe("$$a \\\\ 1$$");
  });

  it("restores JSON-escaped commands only within math", () => {
    expect(
      normalizeOverEscapedLatex(
        "Tab\there $5\times 2$ and $\frac{1}{2} + \beta$",
      ),
    ).toBe("Tab\there $5\\times 2$ and $\\frac{1}{2} + \\beta$");
  });
});

describe("dollarMath", () => {
  it("rewrites backslash math delimiters as the dollars the app renders", () => {
    expect(dollarMath("so \\( x^2 \\) grows, and \\[\\int f\\] too")).toBe(
      "so $x^2$ grows, and $$\\int f$$ too",
    );
  });

  it("leaves dollar math and lone backslash parens alone", () => {
    expect(dollarMath("$f(x)$ and a stray \\( paren")).toBe(
      "$f(x)$ and a stray \\( paren",
    );
  });
});
