import { expect, it } from "vitest";
import { reviewCalendar } from "./activity";

it("keeps one slot per local date, filling gaps and discarding the extra day scanned", () => {
  const days = reviewCalendar("2024-03-12", [
    { date: "2024-02-13", reviews: 30 },
    { date: "2024-02-29", reviews: 3 },
    { date: "2024-03-10", reviews: 2 },
  ]);
  expect(days).toHaveLength(28);
  expect(days[0]).toEqual({ date: "2024-02-14", reviews: 0 });
  expect(days.slice(-3)).toEqual([
    { date: "2024-03-10", reviews: 2 },
    { date: "2024-03-11", reviews: 0 },
    { date: "2024-03-12", reviews: 0 },
  ]);
  expect(days.reduce((sum, day) => sum + day.reviews, 0)).toBe(5);
});
