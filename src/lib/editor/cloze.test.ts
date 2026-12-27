import { describe, expect, it } from "vitest";
import {
  clozeAnswer,
  clozeAnswers,
  clozeNumbers,
  clozeQuestion,
  withoutClozes,
} from "@/lib/editor/cloze";
import { documentText } from "@/lib/editor/document";
import { documentToMarkdown } from "@/lib/editor/document-markdown";
import { clozeDocument } from "@/test/cloze";

describe("cloze syntax", () => {
  it("numbers new blanks after the ones that have a number", () => {
    const front = clozeDocument("{{Paris}} is in {{c4::France}}, {{Europe}}.");

    expect(documentToMarkdown(front)).toBe(
      "{{c5::Paris}} is in {{c4::France}}, {{c6::Europe}}.",
    );
  });

  it.each([
    ["a plain answer", "{{c1::Paris}} is in {{c2::France}}."],
    ["a partly bold answer", "It is {{c1::very **bold** indeed}}."],
    ["inline code", "Run {{c1::`git rebase`}} first."],
    ["a formula", "The area is {{c1::$\\pi r^2$}}."],
    ["an answer with colons", "Use {{c1::std::vector}} here."],
    ["the same number twice", "{{c1::Yin}} and {{c1::yang}}."],
    ["a list", "- {{c1::one}}\n- {{c2::two}}"],
  ])("keeps %s through Markdown", (_name, markdown) => {
    expect(documentToMarkdown(clozeDocument(markdown))).toBe(markdown);
  });

  it.each([
    "An open {{blank",
    "An empty {{}} blank",
    "An empty {{c1::}} blank",
    "A blank of spaces {{ }}",
    "A numbered blank of spaces {{c1:: }}",
  ])("leaves unfinished syntax as text: %s", (markdown) => {
    const document = clozeDocument(markdown);

    expect(clozeNumbers(document)).toEqual([]);
    expect(documentText(document)).toBe(markdown);
  });

  it("does not read code", () => {
    const document = clozeDocument("`{{ x }}`\n\n```\n{{y}}\n```");

    expect(clozeNumbers(document)).toEqual([]);
  });
});

describe("cloze questions", () => {
  const front = clozeDocument(
    "The capital of {{c2::France}} is {{c1::**Pa**ris}}.",
  );

  it("hides only the asked answer, and never carries it along", () => {
    expect(documentText(clozeQuestion(front, 1))).toBe(
      "The capital of France is ?.",
    );
    expect(JSON.stringify(clozeQuestion(front, 2))).not.toContain("France");
  });

  it("fills in the asked answer and marks only that one", () => {
    const answer = clozeAnswer(front, 1);

    expect(documentText(answer)).toBe("The capital of France is Paris.");
    expect(clozeNumbers(answer)).toEqual([1]);
    expect(clozeAnswers(front, 1)).toEqual(["Paris"]);
  });

  it("asks blanks that share a number together", () => {
    const pair = clozeDocument("{{c1::Yin}} and {{c1::yang}}, {{c2::always}}.");

    expect(clozeNumbers(pair)).toEqual([1, 2]);
    expect(documentText(clozeQuestion(pair, 1))).toBe("? and ?, always.");
    expect(clozeAnswers(pair, 1)).toEqual(["Yin", "yang"]);
  });

  it("turns every blank back into text", () => {
    const plain = withoutClozes(front);

    expect(clozeNumbers(plain)).toEqual([]);
    expect(documentText(plain)).toBe("The capital of France is Paris.");
  });
});
