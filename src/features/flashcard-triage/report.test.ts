import { describe, expect, it } from "vitest";
import type { TriageCard } from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import {
  resolveTriageReport,
  triageReportInputSchema,
} from "@/features/flashcard-triage/report";

function card(id: string, folderPath = "Networks"): TriageCard {
  return {
    id,
    frontText: `Front ${id}`,
    backText: `Back ${id}`,
    folderId: `folder-${folderPath}`,
    folderPath,
    lapseCount: 0,
    speakFront: false,
    updatedAt: "2026-04-20T10:00:00.000Z",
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
    reason: string;
  }>,
) {
  return {
    kind: "archive" as const,
    card: "A1",
    duplicates: [],
    concept: "",
    reason: "Exam-only detail.",
    ...overrides,
  };
}

function duplicate(overrides: Parameters<typeof suggestion>[0]) {
  return suggestion({ kind: "merge", ...overrides });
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
        },
        {
          kind: "rewrite",
          card: card("a3"),
          concept: "Why caching speeds up lookups",
          reason: "Exam-only detail.",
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

  it("drops a rewrite without its concept rather than archiving the card", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          suggestion({ kind: "rewrite", card: "A1", concept: " " }),
          suggestion({ card: "A1" }),
        ],
      },
      batch,
    );

    expect(result.suggestions).toEqual([
      { kind: "archive", card: card("a1"), reason: "Exam-only detail." },
    ]);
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

  it("needs a batch card and another card for a merge", () => {
    const result = resolveTriageReport(
      {
        suggestions: [
          duplicate({ card: "A1", duplicates: ["A1"] }),
          duplicate({ card: "B1", duplicates: [] }),
        ],
      },
      batch,
    );

    expect(result.suggestions).toEqual([]);
  });

  it("accepts suggestions that omit fields meant for other kinds", () => {
    const parsed = triageReportInputSchema.parse({
      suggestions: [
        {
          kind: "merge",
          card: "A1",
          duplicates: ["A2"],
          reason: "Same recall target.",
        },
        {
          kind: "archive",
          card: "A3",
          reason: "Exam-only detail.",
        },
      ],
    });

    const result = resolveTriageReport(parsed, batch);
    expect(result.suggestions).toEqual([
      {
        kind: "merge",
        keep: card("a1"),
        duplicates: [card("a2")],
        reason: "Same recall target.",
      },
      {
        kind: "archive",
        card: card("a3"),
        reason: "Exam-only detail.",
      },
    ]);
  });
});
