import { describe, expect, it } from "vitest";
import { barPosition } from "@/components/flashcards/occlusion/bar-position";

const bar = { width: 80, height: 40 };
const stage = { width: 600, height: 400 };
const selection = { x: 200, y: 200, width: 80, height: 40 };

describe("the bar beside selected areas", () => {
  it("lies over the selection, clear of its grips", () => {
    expect(barPosition(bar, stage, selection, [])).toEqual({
      left: 200,
      top: 144,
    });
  });

  it("goes to the side where it covers no other area", () => {
    const above = { ...selection, y: 150 };
    const below = { ...selection, y: 260 };

    expect(barPosition(bar, stage, selection, [above]).top).toBe(256);
    expect(barPosition(bar, stage, selection, [above, below])).toEqual({
      left: 296,
      top: 200,
    });
  });

  it("stays inside the stage beside an area in its corner", () => {
    const corner = { x: 560, y: 0, width: 40, height: 30 };

    expect(barPosition(bar, stage, corner, [])).toEqual({ left: 512, top: 46 });
  });
});
