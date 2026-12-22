import { describe, expect, it } from "vitest";
import {
  freeSpot,
  linkedSpot,
  linkLine,
} from "@/components/concept-maps/concept-map-geometry";

const left = { x: 0, y: 0, width: 100, height: 40 };
const right = { x: 300, y: 0, width: 100, height: 40 };

describe("linkLine", () => {
  it("runs from border to border with its words midway", () => {
    const wide = { ...right, width: 300 };
    expect(linkLine(left, wide, false)).toEqual({
      path: "M 100,20 Q 200,20 300,20",
      label: { x: 200, y: 20 },
    });
  });

  it("bows opposite links apart, with their words at different points", () => {
    const there = linkLine(left, right, true).label;
    const back = linkLine(right, left, true).label;
    expect(Math.sign(there.y - 20)).toBe(-Math.sign(back.y - 20));
    expect(back.x - there.x).toBeGreaterThan(24);
  });

  it("stays finite when one concept lies on another", () => {
    const { path, label } = linkLine(left, left, true);
    expect(path).not.toContain("NaN");
    expect(label).toEqual({ x: 50, y: 20 });
  });
});

describe("placing new concepts", () => {
  it("moves along until nothing is covered", () => {
    const first = { id: "a", text: "A", x: 0, y: 0 };
    const second = { id: "b", text: "B", ...freeSpot([first], { x: 0, y: 0 }) };
    expect(second.x).toBeGreaterThan(first.x);
    const third = freeSpot([first, second], { x: 0, y: 0 });
    expect(third.x).toBeGreaterThan(second.x);
  });

  it("grows a concept toward the chosen side, beside its siblings", () => {
    const from = { id: "a", text: "A", x: 10, y: 0 };
    const right = linkedSpot([from], from, "right");
    expect(right.x).toBeGreaterThan(10);
    expect(right.y).toBe(0);
    const sibling = { id: "b", text: "B", ...right };
    const next = linkedSpot([from, sibling], from, "right");
    expect(next.x).toBe(right.x);
    expect(next.y).toBeGreaterThan(right.y);
    expect(linkedSpot([from], from, "top").y).toBeLessThan(0);
  });
});
