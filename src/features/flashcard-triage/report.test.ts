import { describe, expect, it } from "vitest";
import type { TriageCard } from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import { resolveTriageReport } from "@/features/flashcard-triage/report";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";

function card(id: string, folderPath = "Networks"): TriageCard {
  return {
    id,
    frontText: `Front ${id}`,
    backText: `Back ${id}`,
    folderId: `folder-${folderPath}`,
    folderPath,
    lapseCount: 0,
    speakFront: false,
  };
}

const batch: FlashcardTriageBatch = {
  cards: [card("a1"), card("a2"), card("a3")],
  candidates: [card("b1", "Databases")],
};

function suggestion(
  overrides: Partial<{
    kind: "merge" | "archive" | "rewrite";
    card: string;
    duplicates: string[];
    concept: string;
    drafts: Array<{ front: string; back: string }>;
    reason: string;
  }>,
) {
  return {
    kind: "archive" as const,
    card: "A1",
    duplicates: [],
    concept: "",
    drafts: [],
    reason: "Exam-only detail.",
    ...overrides,
  };
}

function duplicate(overrides: Parameters<typeof suggestion>[0]) {
  return suggestion({
    kind: "merge",
    drafts: [
      {
        front: "What does a cache do?",
        back: "Answers repeated lookups from memory.",
      },
    ],
    ...overrides,
  });
}

describe("resolveTriageReport", () => {
  it("resolves refs into cards, including duplicates from other folders", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          duplicate({ card: "B1", duplicates: ["A2"] }),
          suggestion({
            kind: "rewrite",
            card: "A3",
            concept: "Why caching speeds up lookups",
            drafts: [
              {
                front: "Why does a **cache** speed up repeated lookups?",
                back: "- Answers from memory, skipping the slow source",
              },
            ],
          }),
        ],
      },
      batch,
    );

    expect(result).toEqual({
      suggestions: [
        {
          kind: "merge",
          keep: card("b1", "Databases"),
          duplicates: [card("a2")],
          reason: "Exam-only detail.",
          draft: {
            front: modelMarkdownToDocument("What does a cache do?"),
            back: modelMarkdownToDocument(
              "Answers repeated lookups from memory.",
            ),
          },
        },
        {
          kind: "rewrite",
          card: card("a3"),
          concept: "Why caching speeds up lookups",
          reason: "Exam-only detail.",
          drafts: [
            {
              front: modelMarkdownToDocument(
                "Why does a **cache** speed up repeated lookups?",
              ),
              back: modelMarkdownToDocument(
                "- Answers from memory, skipping the slow source",
              ),
            },
          ],
        },
      ],
    });
  });

  it("keeps each card in one suggestion and drops unknown or out-of-batch targets", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          suggestion({ card: "A1" }),
          duplicate({ card: "A2", duplicates: ["A1", "Z9"] }),
          suggestion({ card: "B1" }),
          suggestion({ card: "A9" }),
        ],
      },
      batch,
    );

    expect(result.suggestions).toEqual([
      { kind: "archive", card: card("a1"), reason: "Exam-only detail." },
    ]);
  });

  it("drops a rewrite without its draft rather than archiving the card", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          suggestion({ kind: "rewrite", card: "A1", concept: "Caching" }),
          suggestion({ card: "A1" }),
        ],
      },
      batch,
    );

    expect(result.suggestions).toEqual([
      { kind: "archive", card: card("a1"), reason: "Exam-only detail." },
    ]);
  });

  it("splits a rewrite into its complete drafts, up to the cap", () => {
    const layer = (n: number) => ({
      front: `Which layer is number ${n}?`,
      back: `Layer ${n}`,
    });
    const result = resolveTriageReport(
      {
        suggestions: [
          suggestion({
            kind: "rewrite",
            card: "A1",
            concept: "Each OSI layer's role",
            drafts: [
              layer(1),
              { front: "Incomplete", back: "" },
              ...[2, 3, 4, 5, 6, 7, 8, 9].map(layer),
            ],
          }),
        ],
      },
      batch,
    );

    const [rewrite] = result.suggestions;
    if (rewrite?.kind !== "rewrite") throw new Error("Expected a rewrite");
    expect(rewrite.drafts).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
        front: modelMarkdownToDocument(layer(n).front),
        back: modelMarkdownToDocument(layer(n).back),
      })),
    );
  });

  it("clips a long reason", () => {
    const result = resolveTriageReport(
      { suggestions: [suggestion({ reason: "x".repeat(400) })] },
      batch,
    );

    expect(result.suggestions[0]?.reason).toHaveLength(300);
  });

  it("drops a merge too large to be real duplicates", () => {
    const many: FlashcardTriageBatch = {
      cards: Array.from({ length: 6 }, (_, index) => card(`m${index}`)),
      candidates: [],
    };

    const result = resolveTriageReport(
      {
        suggestions: [
          duplicate({
            card: "A1",
            duplicates: ["A2", "A3", "A4", "A5", "A6"],
          }),
          suggestion({ card: "A2" }),
        ],
      },
      many,
    );

    expect(result.suggestions).toEqual([
      { kind: "archive", card: card("m1"), reason: "Exam-only detail." },
    ]);
  });

  it("needs a batch card, another card, and the merged draft for a merge", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          duplicate({ card: "A1", duplicates: ["A1"] }),
          duplicate({ card: "B1", duplicates: [] }),
          duplicate({
            card: "A2",
            duplicates: ["A3"],
            drafts: [{ front: "What does a cache do?", back: " " }],
          }),
        ],
      },
      batch,
    );

    expect(result.suggestions).toEqual([]);
  });
});
