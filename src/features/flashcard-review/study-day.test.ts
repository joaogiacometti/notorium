import { describe, expect, it } from "vitest";
import {
  getStudyDayBounds,
  studyDay,
} from "@/features/flashcard-review/study-day";

describe("studyDay and getStudyDayBounds", () => {
  it("rolls over at 04:00 local time in UTC", () => {
    const beforeRollover = new Date("2026-04-12T03:59:59.000Z");
    const atRollover = new Date("2026-04-12T04:00:00.000Z");

    expect(studyDay(beforeRollover, "UTC")).toBe("2026-04-11");
    expect(studyDay(atRollover, "UTC")).toBe("2026-04-12");

    expect(getStudyDayBounds(beforeRollover, "UTC")).toEqual({
      day: "2026-04-11",
      start: new Date("2026-04-11T04:00:00.000Z"),
      end: new Date("2026-04-12T04:00:00.000Z"),
    });
    expect(getStudyDayBounds(atRollover, "UTC")).toEqual({
      day: "2026-04-12",
      start: new Date("2026-04-12T04:00:00.000Z"),
      end: new Date("2026-04-13T04:00:00.000Z"),
    });
  });

  it("keeps late-night reviews in the previous study day in a non-UTC time zone", () => {
    // 06:30 UTC is 03:30 in America/Sao_Paulo (UTC-3): still March 8's study day.
    const lateNight = new Date("2026-03-09T06:30:00.000Z");
    // 07:00 UTC is 04:00 in America/Sao_Paulo: March 9's study day starts.
    const rollover = new Date("2026-03-09T07:00:00.000Z");

    expect(getStudyDayBounds(lateNight, "America/Sao_Paulo")).toEqual({
      day: "2026-03-08",
      start: new Date("2026-03-08T07:00:00.000Z"),
      end: new Date("2026-03-09T07:00:00.000Z"),
    });
    expect(getStudyDayBounds(rollover, "America/Sao_Paulo")).toEqual({
      day: "2026-03-09",
      start: new Date("2026-03-09T07:00:00.000Z"),
      end: new Date("2026-03-10T07:00:00.000Z"),
    });
  });

  it("handles DST spring-forward (23-hour study day) accurately", () => {
    // America/New_York springs forward at 02:00 -> 03:00 on 2026-03-08.
    // 07:59 UTC is 03:59 EDT (before rollover); 08:00 UTC is 04:00 EDT (rollover).
    const before = new Date("2026-03-08T07:59:00.000Z");
    const after = new Date("2026-03-08T08:00:00.000Z");

    expect(getStudyDayBounds(before, "America/New_York")).toEqual({
      day: "2026-03-07",
      start: new Date("2026-03-07T09:00:00.000Z"), // 04:00 EST (UTC-5)
      end: new Date("2026-03-08T08:00:00.000Z"), // 04:00 EDT (UTC-4)
    });
    expect(getStudyDayBounds(after, "America/New_York")).toEqual({
      day: "2026-03-08",
      start: new Date("2026-03-08T08:00:00.000Z"),
      end: new Date("2026-03-09T08:00:00.000Z"),
    });
  });

  it("handles DST fall-back (25-hour study day) accurately", () => {
    // America/New_York falls back at 02:00 -> 01:00 on 2026-11-01.
    // 08:30 UTC is 03:30 EST (still Oct 31 study day); 09:00 UTC is 04:00 EST.
    const before = new Date("2026-11-01T08:30:00.000Z");
    const after = new Date("2026-11-01T09:00:00.000Z");

    expect(getStudyDayBounds(before, "America/New_York")).toEqual({
      day: "2026-10-31",
      start: new Date("2026-10-31T08:00:00.000Z"), // 04:00 EDT (UTC-4)
      end: new Date("2026-11-01T09:00:00.000Z"), // 04:00 EST (UTC-5)
    });
    expect(getStudyDayBounds(after, "America/New_York")).toEqual({
      day: "2026-11-01",
      start: new Date("2026-11-01T09:00:00.000Z"),
      end: new Date("2026-11-02T09:00:00.000Z"),
    });
  });
});
