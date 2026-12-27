import { describe, expect, it } from "vitest";
import {
  boxBetween,
  moveTogether,
  resizeBox,
} from "@/components/flashcards/occlusion/occlusion-geometry";

const min = { x: 0.01, y: 0.01 };

describe("drawing and arranging hidden areas", () => {
  it("draws the same box in any direction, kept inside the picture", () => {
    const drawn = boxBetween({ x: 0.75, y: 0.25 }, { x: 0.25, y: 0.5 });
    expect(drawn).toEqual({ x: 0.25, y: 0.25, width: 0.5, height: 0.25 });
    expect(boxBetween({ x: 0.5, y: 0.5 }, { x: 1.4, y: -0.3 })).toEqual({
      x: 0.5,
      y: 0,
      width: 0.5,
      height: 0.5,
    });
  });

  it("stops every moved box when the first one reaches the edge", () => {
    const left = { x: 0.25, y: 0, width: 0.25, height: 0.25 };
    const right = { x: 0.625, y: 0.5, width: 0.25, height: 0.25 };
    const move = moveTogether(
      new Map([
        [1, [left]],
        [2, [right]],
      ]),
      { x: 0.5, y: 0 },
    );

    expect(move(left).x).toBe(0.375);
    expect(move(right).x).toBe(0.75);
  });

  it("resizes from a corner while the opposite one stays", () => {
    const box = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

    expect(resizeBox(box, "nw", { x: 0.25, y: 0.125 }, min)).toEqual({
      x: 0.5,
      y: 0.375,
      width: 0.25,
      height: 0.375,
    });
    expect(resizeBox(box, "se", { x: 1, y: 1 }, min)).toEqual({
      x: 0.25,
      y: 0.25,
      width: 0.75,
      height: 0.75,
    });
  });

  it("resizes one way only from an edge", () => {
    const box = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

    expect(resizeBox(box, "e", { x: 0.125, y: 0.25 }, min)).toEqual({
      ...box,
      width: 0.625,
    });
    expect(resizeBox(box, "n", { x: 0.125, y: 0.125 }, min)).toEqual({
      ...box,
      y: 0.375,
      height: 0.375,
    });
  });

  it("never turns a box inside out", () => {
    const box = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
    const { width, height } = resizeBox(box, "se", { x: -1, y: -1 }, min);
    expect(width).toBeCloseTo(min.x);
    expect(height).toBeCloseTo(min.y);
  });
});
