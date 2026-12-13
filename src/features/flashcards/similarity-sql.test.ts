import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { flashcard } from "@/db/schema";
import {
  buildAnyCandidateTokenMatchSql,
  buildCandidateMatchCountSql,
  buildCandidateTokenMatchSql,
  buildExactTokenMatchSql,
  escapePgRegex,
} from "@/features/flashcards/similarity-sql";

const dialect = new PgDialect();

describe("similarity SQL builders", () => {
  it("escapes PostgreSQL regex metacharacters", () => {
    expect(escapePgRegex("c++(a.b)")).toBe(String.raw`c\+\+\(a\.b\)`);
  });

  it("matches alphabetic tokens on word boundaries against immutable_unaccent", () => {
    const query = dialect.sqlToQuery(
      buildExactTokenMatchSql(flashcard.frontText, {
        key: "tcp",
        isSalient: true,
        isCjk: false,
      }),
    );

    expect(query.sql).toBe(
      'immutable_unaccent("flashcard"."front_text") ~* $1',
    );
    expect(query.params).toEqual([String.raw`\mtcp\M`]);
  });

  it("matches CJK tokens with ILIKE substring so unspaced scripts match", () => {
    const query = dialect.sqlToQuery(
      buildExactTokenMatchSql(flashcard.frontText, {
        key: "线粒体",
        isSalient: true,
        isCjk: true,
      }),
    );

    expect(query.sql).toBe(
      'immutable_unaccent("flashcard"."front_text") ilike $1',
    );
    expect(query.params).toEqual(["%线粒体%"]);
  });

  it("uses fuzzy word_similarity (<%) only for longer alphabetic tokens", () => {
    const shortToken = dialect.sqlToQuery(
      buildCandidateTokenMatchSql(flashcard.frontText, {
        key: "dns",
        isSalient: true,
        isCjk: false,
      }),
    );
    expect(shortToken.sql).toBe(
      'immutable_unaccent("flashcard"."front_text") ~* $1',
    );

    const longToken = dialect.sqlToQuery(
      buildCandidateTokenMatchSql(flashcard.frontText, {
        key: "mitocondria",
        isSalient: false,
        isCjk: false,
      }),
    );
    expect(longToken.sql).toBe(
      '(immutable_unaccent("flashcard"."front_text") ilike $1 or immutable_unaccent($2) <% immutable_unaccent("flashcard"."front_text"))',
    );
    expect(longToken.params).toEqual(["%mitocondria%", "mitocondria"]);
  });

  it("combines multiple candidate predicates and counts matched tokens", () => {
    const tokens = [
      { key: "tcp", isSalient: true, isCjk: false },
      { key: "protocolo", isSalient: false, isCjk: false },
    ];
    const anySql = buildAnyCandidateTokenMatchSql(flashcard.frontText, tokens);
    expect(anySql).toBeDefined();
    if (!anySql) throw new Error("Expected SQL predicate");
    expect(dialect.sqlToQuery(anySql).sql).toContain(" or ");

    const countSql = buildCandidateMatchCountSql(flashcard.frontText, tokens);
    expect(dialect.sqlToQuery(countSql).sql).toContain("case when");
    expect(dialect.sqlToQuery(countSql).sql).toContain(" + ");
  });

  it("returns undefined / 0 for empty token lists", () => {
    expect(
      buildAnyCandidateTokenMatchSql(flashcard.frontText, []),
    ).toBeUndefined();
    expect(
      dialect.sqlToQuery(buildCandidateMatchCountSql(flashcard.frontText, []))
        .sql,
    ).toBe("0");
  });
});
