import { describe, expect, it } from "vitest";
import {
  selectTriageDuplicateCandidates,
  tokenizeTriageCards,
} from "@/features/flashcard-triage/candidates";
import {
  type CorpusTokenStats,
  tokenizeForSimilarity,
} from "@/features/flashcards/similarity";

interface Card {
  id: string;
  frontText: string;
  backText: string;
}

function statsFor(texts: readonly string[]): CorpusTokenStats {
  const df = new Map<string, number>();
  for (const text of texts) {
    for (const token of tokenizeForSimilarity(text)) {
      df.set(token.key, (df.get(token.key) ?? 0) + 1);
    }
  }
  return { totalCards: texts.length, documentFrequencies: df };
}

describe("selectTriageDuplicateCandidates", () => {
  it("prevents repeated 'O que é...' cards from crowding out real duplicates", () => {
    const batch: Card[] = [
      {
        id: "b-mitose",
        frontText: "O que é mitose?",
        backText: "Divisão celular que gera duas células-filhas idênticas.",
      },
    ];
    const library: Card[] = [
      {
        id: "noise-1",
        frontText: "O que é TCP?",
        backText: "Protocolo de transporte orientado a conexão.",
      },
      {
        id: "noise-2",
        frontText: "O que é UDP?",
        backText: "Protocolo de transporte sem conexão.",
      },
      {
        id: "noise-3",
        frontText: "O que é DNS?",
        backText: "Sistema de resolução de nomes de domínio.",
      },
      {
        id: "noise-4",
        frontText: "O que é ARP?",
        backText: "Protocolo que mapeia IP para endereço MAC.",
      },
      {
        id: "noise-5",
        frontText: "O que é meiose?",
        backText: "Divisão reducional que forma gametas haploides.",
      },
      {
        id: "dup-front",
        frontText: "Defina mitose",
        backText: "Processo equacional de multiplicação somática.",
      },
      {
        id: "dup-back",
        frontText: "Como células somáticas se multiplicam?",
        backText: "Por divisão celular gerando duas células-filhas idênticas.",
      },
    ];

    const all = [...batch, ...library];
    const frontStats = statsFor(all.map((c) => c.frontText));
    const backStats = statsFor(all.map((c) => c.backText));

    const selected = selectTriageDuplicateCandidates(
      tokenizeTriageCards(batch),
      tokenizeTriageCards(library),
      frontStats,
      backStats,
      { perCardLimit: 3 },
    );

    const ids = selected.map((card) => card.id);
    expect(ids).toContain("dup-front");
    expect(ids).toContain("dup-back");
    expect(ids).not.toContain("noise-1");
    expect(ids).not.toContain("noise-2");
    expect(ids).not.toContain("noise-3");
    expect(ids).not.toContain("noise-4");
  });

  it("surfaces rephrased duplicates whose answers match even with different fronts", () => {
    const batch: Card[] = [
      {
        id: "atp-1",
        frontText: "What does mitochondria produce for the cell?",
        backText: "ATP",
      },
    ];
    const library: Card[] = [
      {
        id: "atp-2",
        frontText:
          "Which energy currency molecule is synthesized in cellular respiration?",
        backText: "ATP",
      },
      {
        id: "unrelated-what",
        frontText: "What does DNS resolve for the browser?",
        backText: "Domain names to IP addresses.",
      },
      {
        id: "unrelated-what-2",
        frontText: "What does HTTP status 404 indicate?",
        backText: "Resource not found.",
      },
      {
        id: "unrelated-what-3",
        frontText: "What does TLS encrypt on the wire?",
        backText: "Application payload traffic.",
      },
    ];

    const all = [...batch, ...library];
    const frontStats = statsFor(all.map((c) => c.frontText));
    const backStats = statsFor(all.map((c) => c.backText));

    const selected = selectTriageDuplicateCandidates(
      tokenizeTriageCards(batch),
      tokenizeTriageCards(library),
      frontStats,
      backStats,
    );

    expect(selected.map((card) => card.id)).toEqual(["atp-2"]);
  });
});
