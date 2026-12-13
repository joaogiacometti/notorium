import { type AnyColumn, or, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db/index";
import { flashcard } from "@/db/schema";
import { activeFlashcardFilter } from "@/features/flashcards/active-filter";
import type {
  CorpusTokenStats,
  SimilarityToken,
} from "@/features/flashcards/similarity";
import { buildContainsSearchPattern } from "@/lib/search/pattern";

// Bounds each SQL statement's UNION ALL branch count so large triage batches
// stay small to plan while keeping round trips minimal.
const DF_LOOKUP_CHUNK_SIZE = 32;

// Minimum alphabetic length for `word_similarity` (`<%`) fuzzy retrieval;
// shorter tokens (like "tcp", "ip", "dna") use whole-word regex to stay precise.
const FUZZY_RETRIEVAL_MIN_LEN = 4;

/** Escape PostgreSQL regular expression metacharacters. */
export function escapePgRegex(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function folded(value: AnyColumn | string): SQL<string> {
  return sql<string>`immutable_unaccent(${value})`;
}

/**
 * Exact token-presence predicate against `column` using the exact
 * `immutable_unaccent(column)` expression backed by `*_unaccent_trgm_idx`.
 * CJK tokens match by substring (no spaces between words); alphabetic/numeric
 * tokens match on `\m...\M` word boundaries.
 */
export function buildExactTokenMatchSql(
  column: AnyColumn,
  token: SimilarityToken,
): SQL {
  if (token.isCjk) {
    return sql`${folded(column)} ilike ${buildContainsSearchPattern(token.key)}`;
  }
  const pattern = String.raw`\m${escapePgRegex(token.key)}\M`;
  return sql`${folded(column)} ~* ${pattern}`;
}

/**
 * Recall-oriented token predicate for candidate retrieval on informative tokens.
 * Longer alphabetic tokens also allow `word_similarity` (`<%`) so plurals,
 * minor typos, and close cognates enter the candidate pool before IDF scoring.
 */
export function buildCandidateTokenMatchSql(
  column: AnyColumn,
  token: SimilarityToken,
): SQL {
  if (token.isCjk) {
    return sql`${folded(column)} ilike ${buildContainsSearchPattern(token.key)}`;
  }
  if (token.key.length < FUZZY_RETRIEVAL_MIN_LEN) {
    const pattern = String.raw`\m${escapePgRegex(token.key)}\M`;
    return sql`${folded(column)} ~* ${pattern}`;
  }
  return sql`(${folded(column)} ilike ${buildContainsSearchPattern(token.key)} or ${folded(token.key)} <% ${folded(column)})`;
}

/**
 * OR-combined predicate matching any of `tokens` against `column`, or
 * `undefined` when `tokens` is empty.
 */
export function buildAnyCandidateTokenMatchSql(
  column: AnyColumn,
  tokens: readonly SimilarityToken[],
): SQL | undefined {
  if (tokens.length === 0) return undefined;
  return or(
    ...tokens.map((token) => buildCandidateTokenMatchSql(column, token)),
  );
}

/**
 * Numeric SQL expression counting how many of `tokens` match `column`, used to
 * prioritize multi-token matches before applying a candidate `LIMIT`.
 */
export function buildCandidateMatchCountSql(
  column: AnyColumn,
  tokens: readonly SimilarityToken[],
): SQL<number> {
  if (tokens.length === 0) return sql<number>`0`;
  const terms = tokens.map(
    (token) =>
      sql`case when ${buildCandidateTokenMatchSql(column, token)} then 1 else 0 end`,
  );
  return sql<number>`(${sql.join(terms, sql` + `)})`;
}

/**
 * Count the user's total active flashcards and the document frequency (how many
 * active cards contain each token) in `column`.
 *
 * Each token uses its own literal predicate branch in a `UNION ALL` so
 * PostgreSQL plans each branch against `*_unaccent_trgm_idx` instead of falling
 * back to a dynamic OR scan.
 */
export async function readUserTokenStats(
  userId: string,
  column: AnyColumn,
  tokens: readonly SimilarityToken[],
  existing?: CorpusTokenStats,
): Promise<CorpusTokenStats> {
  const df = new Map<string, number>(existing?.documentFrequencies ?? []);
  const pending: SimilarityToken[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    if (df.has(token.key) || seen.has(token.key)) continue;
    seen.add(token.key);
    pending.push(token);
  }

  let totalCards = existing?.totalCards;

  if (pending.length === 0) {
    if (totalCards === undefined) {
      totalCards = await readActiveFlashcardCount(userId);
    }
    return { totalCards, documentFrequencies: df };
  }

  const chunks: SimilarityToken[][] = [];
  for (let i = 0; i < pending.length; i += DF_LOOKUP_CHUNK_SIZE) {
    chunks.push(pending.slice(i, i + DF_LOOKUP_CHUNK_SIZE));
  }

  const needTotal = totalCards === undefined;
  const [countResult, chunkResults] = await Promise.all([
    needTotal ? readActiveFlashcardCount(userId) : Promise.resolve(totalCards),
    Promise.all(chunks.map((chunk) => readTokenDfChunk(userId, column, chunk))),
  ]);

  for (const rows of chunkResults) {
    for (const row of rows) {
      df.set(row.token_key, Number(row.df));
    }
  }

  return {
    totalCards: countResult ?? 0,
    documentFrequencies: df,
  };
}

export async function readActiveFlashcardCount(
  userId: string,
): Promise<number> {
  const result = await getDb().execute<{ total: number }>(sql`
    SELECT count(*)::int AS total
    FROM ${flashcard}
    WHERE ${flashcard.userId} = ${userId}
      AND ${activeFlashcardFilter()}
  `);
  return Number(result.rows[0]?.total ?? 0);
}

async function readTokenDfChunk(
  userId: string,
  column: AnyColumn,
  chunk: readonly SimilarityToken[],
): Promise<Array<{ token_key: string; df: number }>> {
  const branches = chunk.map(
    (token) => sql`
      SELECT
        ${token.key}::text AS token_key,
        (
          SELECT count(*)::int
          FROM ${flashcard}
          WHERE ${flashcard.userId} = ${userId}
            AND ${activeFlashcardFilter()}
            AND ${buildExactTokenMatchSql(column, token)}
        ) AS df
    `,
  );
  const result = await getDb().execute<{ token_key: string; df: number }>(
    sql.join(branches, sql` UNION ALL `),
  );
  return result.rows;
}
