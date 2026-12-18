import { describe, expect, it } from "vitest";
import {
  clearInk,
  emptyInk,
  endGesture,
  endStroke,
  eraseAlong,
  extendStroke,
  type InkPoint,
  type InkState,
  redoInk,
  startErase,
  startStroke,
  strokeToSvgPath,
  undoInk,
  visibleStrokes,
} from "@/components/flashcards/review/scratchpad-ink";

function draw(state: InkState, points: InkPoint[]): InkState {
  const [first, ...rest] = points;
  return endStroke(extendStroke(startStroke(state, first, true), rest));
}

function erase(state: InkState, path: InkPoint[]): InkState {
  return endGesture(eraseAlong(startErase(state), path));
}

const top: InkPoint[] = [
  [10, 10, 0.5],
  [100, 10, 0.5],
];
const bottom: InkPoint[] = [
  [10, 200, 0.5],
  [100, 200, 0.5],
];

describe("scratchpad ink", () => {
  it("keeps a finished stroke and offers to undo it", () => {
    const ink = draw(emptyInk, top);

    expect(ink.strokes).toHaveLength(1);
    expect(ink.draft).toBeNull();
    expect(undoInk(ink).strokes).toHaveLength(0);
  });

  it("erases only the strokes the eraser passes over", () => {
    const ink = erase(draw(draw(emptyInk, top), bottom), [[50, 12, 0.5]]);

    expect(ink.strokes.map((stroke) => stroke.points)).toEqual([bottom]);
  });

  it("marks what an eraser pass took in place until it lifts", () => {
    const drawn = draw(draw(emptyInk, top), bottom);
    const erasing = eraseAlong(startErase(drawn), [[50, 12, 0.5]]);

    expect(visibleStrokes(erasing)).toEqual([
      { stroke: drawn.strokes[0], erasing: true },
      { stroke: drawn.strokes[1], erasing: false },
    ]);
    expect(visibleStrokes(endGesture(erasing))).toEqual([
      { stroke: drawn.strokes[1], erasing: false },
    ]);
  });

  it("erases a stroke a fast pass jumps across between two points", () => {
    const ink = erase(draw(emptyInk, top), [
      [50, -40, 0.5],
      [50, 60, 0.5],
    ]);

    expect(ink.strokes).toHaveLength(0);
  });

  it("undoes a whole eraser gesture in one step", () => {
    const drawn = draw(draw(emptyInk, top), bottom);
    const erased = erase(drawn, [
      [50, 10, 0.5],
      [50, 200, 0.5],
    ]);

    expect(erased.strokes).toHaveLength(0);
    expect(undoInk(erased).strokes).toEqual(drawn.strokes);
  });

  it("adds no undo step for an eraser gesture that misses", () => {
    const drawn = draw(emptyInk, top);

    expect(erase(drawn, [[500, 500, 0.5]]).past).toEqual(drawn.past);
  });

  it("brings cleared ink back on undo and clears again on redo", () => {
    const drawn = draw(draw(emptyInk, top), bottom);
    const cleared = clearInk(drawn);

    expect(cleared.strokes).toHaveLength(0);
    expect(undoInk(cleared).strokes).toEqual(drawn.strokes);
    expect(redoInk(undoInk(cleared)).strokes).toHaveLength(0);
  });

  it("drops the redo history once a new stroke is drawn", () => {
    const undone = undoInk(draw(emptyInk, top));

    expect(redoInk(draw(undone, bottom)).strokes).toHaveLength(1);
    expect(draw(undone, bottom).future).toHaveLength(0);
  });

  it("outlines a stroke as a closed SVG path", () => {
    const [stroke] = draw(emptyInk, top).strokes;

    expect(strokeToSvgPath(stroke)).toMatch(/^M .* Z$/);
  });
});
