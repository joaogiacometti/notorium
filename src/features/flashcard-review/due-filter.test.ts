import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  buildDueAtFilter,
  buildLearningLaterTodayFilter,
  studyDayScanCutoff,
} from "@/features/flashcard-review/due-filter";

describe("buildDueAtFilter", () => {
  it("counts cards due now, learn-ahead cards within 20 min, and earlier-day cards due before 04:00 rollover", () => {
    const now = new Date("2026-04-12T14:00:00.000Z");

    const query = new PgDialect().sqlToQuery(buildDueAtFilter(now, "UTC"));

    expect(query.params.slice(0, 8)).toEqual([
      new Date("2026-04-13T04:00:00.000Z").toISOString(),
      now.toISOString(),
      new Date("2026-04-12T14:20:00.000Z").toISOString(),
      "learning",
      "relearning",
      "new",
      new Date("2026-04-12T04:00:00.000Z").toISOString(),
      new Date("2026-04-13T04:00:00.000Z").toISOString(),
    ]);
  });

  it("never counts archived cards as due", () => {
    const query = new PgDialect().sqlToQuery(
      buildDueAtFilter(new Date(), "UTC"),
    );

    expect(query.sql).toContain('"archived_at" is null');
  });

  it("extends the scan cutoff past 04:00 when learn-ahead crosses the rollover", () => {
    const nearRollover = new Date("2026-04-12T03:50:00.000Z");

    expect(studyDayScanCutoff(nearRollover, "UTC")).toEqual(
      new Date("2026-04-12T04:10:00.000Z"),
    );
  });

  it("selects same-day learning cards past the 20-min window and before the next 04:00 rollover", () => {
    const now = new Date("2026-04-12T14:00:00.000Z");

    const query = new PgDialect().sqlToQuery(
      buildLearningLaterTodayFilter(now, "UTC"),
    );

    expect(query.params).toEqual([
      "learning",
      "relearning",
      new Date("2026-04-12T14:20:00.000Z").toISOString(),
      new Date("2026-04-13T04:00:00.000Z").toISOString(),
      new Date("2026-04-12T04:00:00.000Z").toISOString(),
    ]);
  });
});
