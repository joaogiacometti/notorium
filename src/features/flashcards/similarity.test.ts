import { describe, expect, it } from "vitest";
import {
  type CorpusTokenStats,
  collectLookupTokens,
  combineTriageFaceScores,
  hasSubstantiveFrontForSimilarity,
  rankSimilarCandidates,
  scoreTokenizedSimilarity,
  selectInformativeTokens,
  tokenizeForSimilarity,
} from "@/features/flashcards/similarity";
import { LIMITS } from "@/lib/config/limits";

function scoreTextSimilarity(
  a: string,
  b: string,
  stats: CorpusTokenStats,
): number {
  return scoreTokenizedSimilarity(
    tokenizeForSimilarity(a),
    tokenizeForSimilarity(b),
    stats,
  );
}

/** Build realistic corpus DF stats directly from an array of card texts. */
function buildCorpusStats(cards: readonly string[]): CorpusTokenStats {
  const df = new Map<string, number>();
  for (const card of cards) {
    for (const token of tokenizeForSimilarity(card)) {
      df.set(token.key, (df.get(token.key) ?? 0) + 1);
    }
  }
  return { totalCards: cards.length, documentFrequencies: df };
}

// Realistic multilingual deck with many repeated question frames.
const REALISTIC_DECK = [
  "O que é TCP?",
  "O que é UDP?",
  "O que é um lock?",
  "O que é um heap?",
  "O que é mitose?",
  "O que é meiose?",
  "O que é fotossíntese?",
  "O que é a mitocôndria?",
  "O que é osmose?",
  "O que é DNS?",
  "O que é ARP?",
  "Qual a diferença entre mitose e meiose?",
  "Qual a diferença entre DNA e RNA?",
  "Qual a diferença entre TCP e UDP?",
  "Qual a diferença entre HTTP e HTTPS?",
  "Qual a diferença entre stack e heap?",
  "Como funciona o DNS?",
  "Como funciona o ARP?",
  "Como funciona a fotossíntese?",
  "What is TCP?",
  "What is UDP?",
  "What is a DNS?",
  "What is a URL?",
  "What is a heap?",
  "What is a stack?",
  "What is mitosis?",
  "What is meiosis?",
  "What is the role of kernel?",
  "What is the role of buffer?",
  "What is the role of mitochondria?",
  "What is the difference between stack and heap?",
  "What is the difference between process and thread?",
  "What does DNS do?",
  "¿Qué es la mitosis?",
  "¿Qué es la meiosis?",
  "¿Qué es REST?",
  "¿Qué es SOAP?",
  "Qu'est-ce que l'ADN ?",
  "Qu'est-ce que l'ARN ?",
  "Qu'est-ce que le DNS ?",
  "Was ist ein Mutex?",
  "Was ist ein Semaphor?",
  "Was ist ein Kernel?",
  "ミトコンドリアとは何ですか？",
  "リボソームとは何ですか？",
  "光合成とは何ですか？",
  "什么是线粒体？",
  "什么是核糖体？",
  "什么是光合作用？",
];

// Focused Portuguese deck where "O que é" / "Qual a diferença entre" dominate.
const PORTUGUESE_DECK = [
  "O que é TCP?",
  "O que é UDP?",
  "O que é DNS?",
  "O que é ARP?",
  "O que é um lock?",
  "O que é um heap?",
  "O que é mitose?",
  "O que é meiose?",
  "O que é fotossíntese?",
  "O que é a mitocôndria?",
  "Qual a diferença entre mitose e meiose?",
  "Qual a diferença entre DNA e RNA?",
  "Qual a diferença entre TCP e UDP?",
  "Qual a diferença entre HTTP e HTTPS?",
  "Qual a diferença entre stack e heap?",
  "Como funciona o DNS?",
  "Como funciona o ARP?",
  "Como funciona o TLS?",
  "No React, para que serve useEffect?",
  "No React, para que serve useMemo?",
  "No React, para que serve useCallback?",
  "No React, para que serve useRef?",
  "No React, para que serve Context?",
  "No React, para que serve Suspense?",
  "Calcule \\frac{d}{dx} \\sin(x)",
  "Calcule \\frac{d}{dx} \\ln(x)",
  "Calcule \\frac{d}{dx} \\cos(x)",
  "Calcule \\frac{d}{dx} \\tan(x)",
  "Calcule \\frac{d}{dx} e^x",
  "Calcule \\frac{d}{dx} x^n",
];

describe("tokenizeForSimilarity", () => {
  it("folds accents, strips visual LaTeX commands, and marks technical acronyms as salient", () => {
    const tokens = tokenizeForSimilarity(
      "O que é \\text{TCP} e \\mathrm{H2O} na mitocôndria?",
    );
    const byKey = new Map(tokens.map((t) => [t.key, t]));

    expect(byKey.get("o")?.isSalient).toBe(false);
    expect(byKey.get("que")?.isSalient).toBe(false);
    expect(byKey.get("e")?.isSalient).toBe(false);
    expect(byKey.get("tcp")?.isSalient).toBe(true);
    expect(byKey.get("h2o")?.isSalient).toBe(true);
    expect(byKey.get("mitocondria")).toBeDefined();
    expect(byKey.has("text")).toBe(false);
    expect(byKey.has("mathrm")).toBe(false);
  });

  it("does not treat every word in an ALL-CAPS sentence as an acronym", () => {
    const tokens = tokenizeForSimilarity("WHAT IS MITOSIS?");
    expect(tokens.every((token) => !token.isSalient)).toBe(true);
  });

  it("keeps short all-caps acronym titles salient and substantive", () => {
    const tokens = tokenizeForSimilarity("DNS / DHCP");
    expect(tokens.every((token) => token.isSalient)).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("DNS / DHCP")).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("REST API")).toBe(true);
  });

  it("splits Japanese Katakana/Kanji content from Hiragana grammar particles", () => {
    const tokens = tokenizeForSimilarity("ミトコンドリアとは何ですか？");
    const keys = tokens.map((t) => t.key);

    expect(keys).toContain("ミトコンドリア");
    expect(keys).toContain("とは");
    expect(keys).toContain("ですか");
    expect(tokens.find((t) => t.key === "ミトコンドリア")?.isSalient).toBe(
      true,
    );
    expect(tokens.find((t) => t.key === "とは")?.isSalient).toBe(false);
  });

  it("segments unspaced Han text into words and marks multi-char nouns salient", () => {
    const tokens = tokenizeForSimilarity("什么是线粒体？");
    const keys = tokens.map((t) => t.key);

    expect(keys).toContain("线粒体");
    expect(keys).toContain("什么");
    expect(tokens.find((t) => t.key === "线粒体")?.isSalient).toBe(true);
    expect(tokens.find((t) => t.key === "是")?.isSalient).toBe(false);
  });
});

describe("hasSubstantiveFrontForSimilarity", () => {
  it("rejects short or bare interrogative prefixes while typing", () => {
    expect(hasSubstantiveFrontForSimilarity("DNS")).toBe(false);
    expect(hasSubstantiveFrontForSimilarity("O que é ")).toBe(false);
    expect(hasSubstantiveFrontForSimilarity("O que é o ")).toBe(false);
    expect(hasSubstantiveFrontForSimilarity("What is ")).toBe(false);
    expect(hasSubstantiveFrontForSimilarity("What is a ")).toBe(false);
    expect(hasSubstantiveFrontForSimilarity("¿Qué es la ")).toBe(false);
  });

  it("accepts fronts once a real subject or acronym is present", () => {
    expect(hasSubstantiveFrontForSimilarity("O que é TCP?")).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("What is DNS?")).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("What is mitosis?")).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("What is a cell?")).toBe(true);
    expect(hasSubstantiveFrontForSimilarity("HTTP 404 error")).toBe(true);
  });
});

describe("scoreTextSimilarity — false positives across languages", () => {
  const minScore = LIMITS.similarFlashcardMinScore;
  const ptStats = buildCorpusStats(PORTUGUESE_DECK);
  const multiStats = buildCorpusStats(REALISTIC_DECK);

  it.each([
    ["Portuguese: O que é TCP vs UDP", "O que é TCP?", "O que é UDP?", ptStats],
    [
      "Portuguese: O que é um lock vs heap",
      "O que é um lock?",
      "O que é um heap?",
      ptStats,
    ],
    [
      "Portuguese: bare prefix vs full card",
      "O que é ",
      "O que é mitose?",
      ptStats,
    ],
    [
      "Portuguese: Qual a diferença entre X e Y",
      "Qual a diferença entre mitose e meiose?",
      "Qual a diferença entre DNA e RNA?",
      ptStats,
    ],
    [
      "Portuguese: Como funciona DNS vs ARP",
      "Como funciona o DNS?",
      "Como funciona o ARP?",
      ptStats,
    ],
    [
      "Portuguese: sibling terms mitose vs meiose",
      "O que é mitose?",
      "O que é meiose?",
      ptStats,
    ],
    [
      "Portuguese: custom React deck template",
      "No React, para que serve useEffect?",
      "No React, para que serve useMemo?",
      ptStats,
    ],
    [
      "Portuguese: repeated LaTeX derivative template",
      "Calcule \\frac{d}{dx} \\sin(x)",
      "Calcule \\frac{d}{dx} \\ln(x)",
      ptStats,
    ],
    [
      "English: What is a DNS vs URL",
      "What is a DNS?",
      "What is a URL?",
      multiStats,
    ],
    [
      "English: What is the role of kernel vs buffer",
      "What is the role of kernel?",
      "What is the role of buffer?",
      multiStats,
    ],
    [
      "English: difference between stack/heap vs process/thread",
      "What is the difference between stack and heap?",
      "What is the difference between process and thread?",
      multiStats,
    ],
    [
      "Spanish: ¿Qué es REST vs SOAP?",
      "¿Qué es REST?",
      "¿Qué es SOAP?",
      multiStats,
    ],
    [
      "French: Qu'est-ce que l'ADN vs l'ARN",
      "Qu'est-ce que l'ADN ?",
      "Qu'est-ce que l'ARN ?",
      multiStats,
    ],
    [
      "German: Was ist ein Mutex vs Semaphor",
      "Was ist ein Mutex?",
      "Was ist ein Semaphor?",
      multiStats,
    ],
    [
      "Japanese: ミトコンドリア vs リボソーム with とは何ですか",
      "ミトコンドリアとは何ですか？",
      "リボソームとは何ですか？",
      multiStats,
    ],
    [
      "Chinese: 什么是线粒体 vs 什么是核糖体",
      "什么是线粒体？",
      "什么是核糖体？",
      multiStats,
    ],
  ])("does not flag unrelated pair: %s", (_label, a, b, stats) => {
    expect(scoreTextSimilarity(a, b, stats)).toBeLessThan(minScore);
  });

  it("also avoids false positives in tiny cold-start decks (1-3 cards)", () => {
    const tinySingle = buildCorpusStats(["O que é TCP?"]);
    expect(
      scoreTextSimilarity("O que é UDP?", "O que é TCP?", tinySingle),
    ).toBeLessThan(minScore);

    const tinyEn = buildCorpusStats(["What is a DNS?", "What is a heap?"]);
    expect(
      scoreTextSimilarity("What is a URL?", "What is a DNS?", tinyEn),
    ).toBeLessThan(minScore);
    expect(
      scoreTextSimilarity("What is ", "What is a DNS?", tinyEn),
    ).toBeLessThan(minScore);
  });
});

describe("scoreTextSimilarity — true positives across languages", () => {
  const minScore = LIMITS.similarFlashcardMinScore;
  const ptStats = buildCorpusStats(PORTUGUESE_DECK);
  const multiStats = buildCorpusStats(REALISTIC_DECK);

  it.each([
    [
      "English: rephrased DNS question",
      "What does DNS resolve?",
      "What does DNS do?",
      multiStats,
    ],
    [
      "English: reordered DNS question",
      "DNS: what does it resolve?",
      "What does DNS do?",
      multiStats,
    ],
    [
      "Portuguese: different question wrapper, same concept",
      "Defina mitose",
      "O que é mitose?",
      ptStats,
    ],
    [
      "Portuguese: accent/punctuation differences",
      "O que e fotossintese",
      "O que é fotossíntese?",
      ptStats,
    ],
    [
      "Portuguese: plural inflection",
      "Qual a função das mitocôndrias?",
      "O que é a mitocôndria?",
      ptStats,
    ],
    [
      "Portuguese: minor typo in subject word",
      "O que é mitocondira?",
      "O que é a mitocôndria?",
      ptStats,
    ],
    [
      "Portuguese: reordered comparison",
      "Diferença entre UDP e TCP",
      "Qual a diferença entre TCP e UDP?",
      ptStats,
    ],
    [
      "Bilingual cognate: PT vs EN",
      "What is mitochondria?",
      "O que é a mitocôndria?",
      multiStats,
    ],
    [
      "Japanese: same concept with different question framing",
      "ミトコンドリアの役割は？",
      "ミトコンドリアとは何ですか？",
      multiStats,
    ],
    [
      "Chinese: same concept with different question framing",
      "线粒体的功能是什么？",
      "什么是线粒体？",
      multiStats,
    ],
    [
      "Short technical acronym card",
      "What does HTTP 404 mean?",
      "HTTP 404",
      buildCorpusStats(["HTTP 404", "What is TCP?", "What is DNS?"]),
    ],
  ])("flags genuine duplicate pair: %s", (_label, a, b, stats) => {
    expect(scoreTextSimilarity(a, b, stats)).toBeGreaterThanOrEqual(minScore);
  });
});

describe("selectInformativeTokens & ranking", () => {
  it("drops repeated question frames when selecting Postgres lookup tokens", () => {
    const ptStats = buildCorpusStats(PORTUGUESE_DECK);
    const tokens = tokenizeForSimilarity("O que é o protocolo TCP?");
    const informative = selectInformativeTokens(tokens, ptStats, 4).map(
      (t) => t.key,
    );

    expect(informative).toContain("tcp");
    expect(informative).toContain("protocolo");
    expect(informative).not.toContain("o");
    expect(informative).not.toContain("que");
    expect(informative).not.toContain("e");
  });

  it("ranks genuine duplicates first and excludes unrelated same-prefix cards", () => {
    const ptStats = buildCorpusStats(PORTUGUESE_DECK);
    const queryTokens = tokenizeForSimilarity("Para que serve o TCP?");
    const candidates = [
      { id: "udp", front: "O que é UDP?" },
      { id: "lock", front: "O que é um lock?" },
      { id: "tcp", front: "O que é TCP?" },
      { id: "tcp-role", front: "Qual a função do TCP?" },
    ];

    const ranked = rankSimilarCandidates(
      queryTokens,
      candidates,
      (card) => tokenizeForSimilarity(card.front),
      ptStats,
      { minScore: LIMITS.similarFlashcardMinScore, limit: 3 },
    );

    expect(ranked.map((entry) => entry.item.id)).toEqual(["tcp", "tcp-role"]);
  });

  it("prioritizes repeated boilerplate tokens when capping batch DF lookups", () => {
    const batch = [
      tokenizeForSimilarity("O que é electromagnetism?"),
      tokenizeForSimilarity("O que é photosynthesis?"),
      tokenizeForSimilarity("O que é thermodynamics?"),
    ];
    const lookup = collectLookupTokens(batch, 2).map((t) => t.key);
    expect(lookup[0]).toBe("que");
  });

  it("combines front and back scores for triage candidate retrieval", () => {
    expect(combineTriageFaceScores(0.1, 0.85)).toBeGreaterThan(0.7);
    expect(combineTriageFaceScores(0.4, 0.4)).toBeGreaterThan(0.45);
    expect(combineTriageFaceScores(0.8, 0)).toBeCloseTo(0.8);
  });
});
