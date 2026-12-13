import { LIMITS } from "@/lib/config/limits";

export interface SimilarityToken {
  /** Accent-folded lowercase canonical form used for matching and DF lookups. */
  key: string;
  /**
   * True for short technical markers that stay meaningful even when 1-4 chars:
   * acronyms/mixed-case terms ("TCP", "pH", "mRNA"), digit-bearing tokens
   * ("O2", "404", "3D"), LaTeX math symbols ("\sin", "\ln"), and multi-char
   * Han/Katakana content segments.
   */
  isSalient: boolean;
  /**
   * CJK tokens live inside unspaced runs, so Postgres matches them by
   * substring (`ILIKE`) rather than `\m...\M` word boundaries.
   */
  isCjk: boolean;
}

// Purely structural/visual LaTeX commands that carry no subject meaning.
// Mathematical functions/symbols (\sin, \ln, \sum, \int, \pi) are preserved
// and marked salient so `\sin(x)` vs `\ln(x)` stay distinct even in short cards.
const LATEX_STRUCTURAL_COMMAND_RE =
  /\\(?:left|right|text|mathrm|mathbf|mathit|mathcal|mathbb|mathsf|mathtt|operatorname|displaystyle|scriptstyle|textstyle|bigl?|bigr?|Bigl?|Bigr?|biggl?|biggr?|quad|qquad|hspace|vspace|phantom|color|textcolor|frac|dfrac|tfrac)\b/g;

const LATEX_MATH_COMMAND_RE = /\\([a-zA-Z]{2,})\b/g;

// Built-in ICU word segmenter for unspaced Han scripts (Chinese/Japanese kanji).
const HAN_WORD_SEGMENTER = new Intl.Segmenter("zh", { granularity: "word" });

// Non-decomposing Latin characters folded like PostgreSQL's `unaccent.rules`.
const EXTRA_LATIN_FOLD: Record<string, string> = {
  ß: "ss",
  ø: "o",
  ł: "l",
  đ: "d",
  ð: "d",
  þ: "th",
  æ: "ae",
  œ: "oe",
};

const WORD_RUN_RE = /[\p{L}\p{N}\p{M}]+/gu;
const ALPHA_WORD_RE = /\p{L}+/gu;
const HAN_RE = /\p{Script=Han}/u;
const KATAKANA_RE = /\p{Script=Katakana}/u;
const HIRAGANA_RE = /\p{Script=Hiragana}/u;
const UPPERCASE_LETTER_RE = /\p{Lu}/gu;
const LOWERCASE_LETTER_RE = /\p{Ll}/u;
const MIXED_INTERNAL_CAPS_RE = /\p{Ll}\p{Lu}/u;
const DIGIT_RE = /\p{N}/u;

// Cap query tokens sent to Postgres for DF lookup and candidate retrieval.
const MAX_SIMILARITY_QUERY_TOKENS = 16;

type CharScript = "han" | "katakana" | "hiragana" | "other";

function charScript(ch: string): CharScript {
  if (HAN_RE.test(ch)) return "han";
  if (KATAKANA_RE.test(ch)) return "katakana";
  if (HIRAGANA_RE.test(ch)) return "hiragana";
  return "other";
}

function foldForSimilarity(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[ßøłđðþæœ]/g, (char) => EXTRA_LATIN_FOLD[char] ?? char);
}

function splitByCjkScript(
  run: string,
): Array<{ text: string; script: CharScript }> {
  const parts: Array<{ text: string; script: CharScript }> = [];
  let currentText = "";
  let currentScript: CharScript | null = null;

  for (const ch of run) {
    const script = charScript(ch);
    if (currentScript === null || script === currentScript) {
      currentText += ch;
      currentScript = script;
    } else {
      parts.push({ text: currentText, script: currentScript });
      currentText = ch;
      currentScript = script;
    }
  }
  if (currentText && currentScript) {
    parts.push({ text: currentText, script: currentScript });
  }
  return parts;
}

/**
 * Detect shouted all-caps sentences ("WHAT IS MITOSIS?") without mistaking
 * short 1-2 word acronym titles ("HTTP 404", "TCP/IP", "DNS / DHCP") for
 * shouted prose.
 */
function isShoutedSentence(text: string): boolean {
  if (LOWERCASE_LETTER_RE.test(text)) return false;
  const words = text.match(ALPHA_WORD_RE);
  return words !== null && words.length >= 3;
}

function isSalientAlphabeticToken(raw: string, shouted: boolean): boolean {
  if (DIGIT_RE.test(raw)) return true;
  if (shouted) return false;
  if (MIXED_INTERNAL_CAPS_RE.test(raw)) return true;
  const upperCount = raw.match(UPPERCASE_LETTER_RE)?.length ?? 0;
  return upperCount >= 2;
}

/**
 * Extract unique normalized tokens from flashcard text across Latin, Cyrillic,
 * Greek, Arabic, Hangul, Japanese, Chinese, and LaTeX content.
 *
 * @example
 * tokenizeForSimilarity("O que é TCP?").map((t) => t.key); // ["o", "que", "e", "tcp"]
 */
export function tokenizeForSimilarity(text: string): SimilarityToken[] {
  const cleaned = text.replaceAll(LATEX_STRUCTURAL_COMMAND_RE, " ");
  const latexCommands = new Set<string>();
  for (const match of cleaned.matchAll(LATEX_MATH_COMMAND_RE)) {
    latexCommands.add(match[1].toLowerCase());
  }
  const shouted = isShoutedSentence(cleaned);
  const byKey = new Map<string, SimilarityToken>();

  const record = (token: SimilarityToken) => {
    const existing = byKey.get(token.key);
    if (!existing) {
      byKey.set(token.key, token);
      return;
    }
    if (token.isSalient && !existing.isSalient) {
      byKey.set(token.key, { ...existing, isSalient: true });
    }
  };

  for (const match of cleaned.matchAll(WORD_RUN_RE)) {
    const rawRun = match[0];
    for (const part of splitByCjkScript(rawRun)) {
      if (part.script === "han") {
        for (const segment of HAN_WORD_SEGMENTER.segment(part.text)) {
          if (!segment.isWordLike) continue;
          const chars = Array.from(segment.segment);
          // Multi-character Han words ("线粒体", "光合成") are content nouns;
          // single Han chars ("是", "的", "何") are frequently grammatical.
          record({
            key: segment.segment,
            isSalient: chars.length >= 2,
            isCjk: true,
          });
        }
        continue;
      }

      if (part.script === "katakana") {
        record({ key: part.text, isSalient: true, isCjk: true });
        continue;
      }

      if (part.script === "hiragana") {
        // Hiragana runs in Japanese are mostly grammatical particles/endings
        // ("とは", "ですか"); keep them as non-salient so IDF + prior dampen them.
        record({ key: part.text, isSalient: false, isCjk: true });
        continue;
      }

      const key = foldForSimilarity(part.text);
      if (!key) continue;
      record({
        key,
        isSalient:
          latexCommands.has(key) ||
          isSalientAlphabeticToken(part.text, shouted),
        isCjk: false,
      });
    }
  }

  return Array.from(byKey.values());
}

/**
 * Cheap client/server gate: whether a front draft has enough potentially
 * informative text to bother querying Postgres (avoids firing while typing
 * "O que é " or "What is ").
 */
export function hasSubstantiveFrontForSimilarity(frontText: string): boolean {
  const trimmed = frontText.trim();
  if (trimmed.length < LIMITS.similarFlashcardFrontMinChars) return false;
  const tokens = tokenizeForSimilarity(trimmed);
  if (tokens.length === 0) return false;
  // Require either a salient token (acronym/number/CJK content), a word of
  // length >= 5, or at least two 4+ char words. Bare prefixes like "O que é "
  // or "What is " have none of these.
  let mediumCount = 0;
  for (const token of tokens) {
    if (token.isSalient) return true;
    if (!token.isCjk && token.key.length >= 5) return true;
    if (!token.isCjk && token.key.length === 4) mediumCount += 1;
  }
  return mediumCount >= 2;
}

function isDfLookupCandidate(token: SimilarityToken): boolean {
  return token.isSalient || token.isCjk || token.key.length >= 3;
}

/**
 * Tokens from a single card worth querying DF for in Postgres.
 * Very short (1-2 char) lowercase alphabetic words already carry tiny cold-start
 * weight and cannot use `gin_trgm_ops`, so skipping them keeps DF index-backed.
 */
export function selectTokensForDfLookup(
  tokens: readonly SimilarityToken[],
  maxCount = MAX_SIMILARITY_QUERY_TOKENS,
): SimilarityToken[] {
  return tokens
    .filter(isDfLookupCandidate)
    .sort((a, b) => {
      if (a.isSalient !== b.isSalient) return a.isSalient ? -1 : 1;
      return b.key.length - a.key.length;
    })
    .slice(0, maxCount);
}

/**
 * Collect distinct DF-lookup tokens across many cards, skipping keys already
 * present in `known`. Prioritizes tokens that repeat across the input cards so
 * frequent boilerplate ("que", "what", "para") is never truncated away when
 * capping a large triage batch.
 */
export function collectLookupTokens(
  tokenLists: readonly (readonly SimilarityToken[])[],
  limit: number,
  known?: ReadonlyMap<string, number>,
): SimilarityToken[] {
  const entries = new Map<string, { token: SimilarityToken; count: number }>();
  for (const tokens of tokenLists) {
    for (const token of tokens) {
      if (!isDfLookupCandidate(token) || known?.has(token.key)) continue;
      const existing = entries.get(token.key);
      if (!existing) {
        entries.set(token.key, { token, count: 1 });
      } else {
        existing.count += 1;
        if (token.isSalient && !existing.token.isSalient) {
          existing.token = { ...existing.token, isSalient: true };
        }
      }
    }
  }
  return Array.from(entries.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.token.isSalient !== b.token.isSalient) {
        return a.token.isSalient ? -1 : 1;
      }
      return b.token.key.length - a.token.key.length;
    })
    .slice(0, limit)
    .map((entry) => entry.token);
}
