import { describe, expect, it } from "vitest";
import { resolveTriageDrafts } from "@/features/flashcard-triage/drafts";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";

const layer = (n: number) => ({
  front: `Which layer is number ${n}?`,
  back: `Layer ${n}`,
});

const asDocuments = (draft: { front: string; back: string }) => ({
  front: modelMarkdownToDocument(draft.front),
  back: modelMarkdownToDocument(draft.back),
});

describe("resolveTriageDrafts", () => {
  it("keeps a split's complete drafts, up to the cap", () => {
    const result = resolveTriageDrafts(
      {
        drafts: [
          layer(1),
          { front: "Incomplete", back: " " },
          ...[2, 3, 4, 5, 6, 7, 8, 9].map(layer),
        ],
      },
      "rewrite",
    );

    expect(result.drafts).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) => asDocuments(layer(n))),
    );
  });

  it("keeps one card for a merge", () => {
    const result = resolveTriageDrafts(
      { drafts: [layer(1), layer(2)] },
      "merge",
    );

    expect(result.drafts).toEqual([asDocuments(layer(1))]);
  });

  it("clips a long face rather than dropping the draft", () => {
    const result = resolveTriageDrafts(
      { drafts: [{ front: "What is a cache?", back: "x".repeat(2000) }] },
      "rewrite",
    );

    expect(result.drafts).toEqual([
      asDocuments({ front: "What is a cache?", back: `${"x".repeat(1499)}…` }),
    ]);
  });
});
