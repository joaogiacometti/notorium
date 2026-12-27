// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  buildDocumentContext,
  buildEpubContext,
  buildPdfContext,
  buildReviewContext,
} from "@/components/assistant/study-context-content";
import {
  describeStudyContext,
  studyContextSchema,
} from "@/features/assistant/study-context";
import { assistantChatRequestSchema } from "@/features/assistant/validation";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import { testArea, testOcclusion } from "@/test/occlusion";

describe("study context snapshots", () => {
  it("preserves note structure and math without attachment URLs", () => {
    const context = buildDocumentContext(
      "note",
      "Variance",
      "Stats",
      testDocument(
        '<p>Variance</p><ul><li>Spread</li></ul><span data-type="inline-math" data-latex="x^2"></span><img src="https://private/image">',
      ),
    );
    expect(context.content).toContain("x^2");
    expect(context.content).toMatch(/-\s+Spread/);
    expect(context.content).toContain("(image)");
    expect(context.content).not.toContain("https://private");
    expect(context.partial).toBe(false);
  });
  it("preserves URL text without interpreting it as an image", () => {
    const html = "<p>Look at this:</p><p>https://example.com/figure.png</p>";
    const note = buildDocumentContext("note", "Figure", "", testDocument(html));
    const card = buildReviewContext(
      {
        type: "basic",
        part: 1,
        occlusion: null,
        front: testDocument(html),
        back: testDocument("Answer"),
      },
      "",
      false,
    );
    expect(note.content).toContain("https://example.com/figure.png");
    expect(card.front).toContain("https://example.com/figure.png");
    expect(note.content).not.toContain("(image)");
  });
  it("caps documents and advertises partial context", () => {
    const context = buildDocumentContext(
      "note",
      "Long",
      "",
      testDocument("x".repeat(12001)),
    );
    expect(context.content).toHaveLength(12000);
    expect(describeStudyContext(context)).toContain("partial context");
    expect(
      studyContextSchema.safeParse({ ...context, content: "x".repeat(12001) })
        .success,
    ).toBe(false);
  });
  it("marks an unrevealed answer hidden and updates card content and mode", () => {
    const card = {
      type: "basic" as const,
      part: 1,
      occlusion: null,
      front: testDocument('<p>Question</p><img src="https://private/image">'),
      back: testDocument("Hidden answer"),
    };
    expect(buildReviewContext(card, "Math", false)).toMatchObject({
      hiddenBack: "Hidden answer",
    });
    expect(buildReviewContext(card, "Math", false)).not.toHaveProperty("back");
    expect(
      JSON.stringify(buildReviewContext(card, "Math", false)),
    ).not.toContain("https://private");
    expect(buildReviewContext(card, "Math", true)).toMatchObject({
      back: "Hidden answer",
    });
    expect(buildReviewContext(card, "Math", true)).not.toHaveProperty(
      "hiddenBack",
    );
    expect(
      buildReviewContext(
        {
          ...card,
          front: testDocument("Next"),
          back: testDocument("Next answer"),
        },
        "Math",
        false,
      ),
    ).toMatchObject({ front: "Next" });
  });
  it("shares a cloze question without its answer until it is revealed", () => {
    const card = {
      type: "cloze" as const,
      part: 2,
      occlusion: null,
      front: clozeDocument("{{c1::Paris}} is in {{c2::France}}"),
      back: testDocument(""),
    };

    const hidden = buildReviewContext(card, "Geography", false);
    expect(hidden.front).toContain("Paris is in");
    expect(hidden.front).not.toContain("France");
    expect(hidden).toMatchObject({ hiddenBack: "France" });
    expect(buildReviewContext(card, "Geography", true)).toMatchObject({
      back: "France",
    });
  });
  it("says that a picture question cannot be seen", () => {
    const context = buildReviewContext(
      {
        type: "image_occlusion",
        part: 1,
        occlusion: testOcclusion([testArea(1)]),
        front: testDocument(""),
        back: testDocument(""),
      },
      "Biology",
      false,
    );
    expect(context.front).toContain("not available");
    expect(JSON.stringify(context)).not.toContain("cell.webp");
  });
  it("distinguishes hidden and revealed answers", () => {
    expect(describeStudyContext({ kind: "review", front: "Q" })).toContain(
      "review card · answer hidden",
    );
    expect(
      describeStudyContext({
        kind: "review",
        front: "Q",
        back: "A",
      }),
    ).toContain("front and answer");
  });
  it("rejects competing draft and study context", () => {
    expect(
      assistantChatRequestSchema.safeParse({
        draft: { sessionId: "s", revision: 0, front: "Q", back: "A" },
        context: { kind: "review", front: "Q" },
        messages: [
          { id: "m", role: "user", parts: [{ type: "text", text: "Explain" }] },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("PDF study context", () => {
  const pdf = { id: "pdf-1", title: "Cell biology" };

  it("labels the page and whether the text is a selection", () => {
    const page = buildPdfContext(pdf, "Biology", {
      page: 42,
      scope: "page",
      text: "Mitochondria",
    });
    const selection = { ...page, scope: "selection" as const };
    expect(studyContextSchema.safeParse(page).success).toBe(true);
    expect(describeStudyContext(page)).toBe("Using PDF: Cell biology · p. 42");
    expect(describeStudyContext(selection)).toBe(
      "Using selection · p. 42 · “Mitochondria”",
    );
  });
  it("caps long text and flags pages without selectable text", () => {
    const long = buildPdfContext(pdf, "", {
      page: 1,
      scope: "selection",
      text: "x".repeat(12001),
    });
    const scanned = buildPdfContext(pdf, "", {
      page: 2,
      scope: "page",
      text: "",
    });
    expect(long.content).toHaveLength(12000);
    expect(describeStudyContext(long)).toContain("partial context");
    expect(describeStudyContext(scanned)).toContain("no selectable text");
  });
});

describe("EPUB study context", () => {
  const book = { id: "epub-1", title: "Origin of Species" };

  it("labels the chapter and whether the text is a selection", () => {
    const view = buildEpubContext(book, "Biology", {
      chapter: "Variation under nature",
      scope: "view",
      text: "Species vary.",
    });
    const selection = { ...view, scope: "selection" as const };

    expect(studyContextSchema.safeParse(view).success).toBe(true);
    expect(describeStudyContext(view)).toBe(
      "Using EPUB: Origin of Species · Variation under nature",
    );
    expect(describeStudyContext(selection)).toBe(
      "Using selection · Variation under nature · “Species vary.”",
    );
  });

  it("caps long text and leaves out a missing chapter", () => {
    const long = buildEpubContext(book, "", {
      scope: "view",
      text: "x".repeat(12001),
    });

    expect(long.content).toHaveLength(12000);
    expect(long).not.toHaveProperty("chapter");
    expect(describeStudyContext(long)).toBe(
      "Using EPUB: Origin of Species · partial context",
    );
  });
});
