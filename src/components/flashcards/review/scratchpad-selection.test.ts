import { describe, expect, it } from "vitest";
import {
  emptyInk,
  endPress,
  endStroke,
  extendStroke,
  type InkPoint,
  type InkState,
  startStroke,
  undoInk,
} from "@/components/flashcards/review/scratchpad-ink";
import {
  deleteSelection,
  dragSelect,
  pressSelect,
} from "@/components/flashcards/review/scratchpad-selection";

function draw(state: InkState, points: InkPoint[]): InkState {
  const [first, ...rest] = points;
  return endStroke(extendStroke(startStroke(state, first, true), rest));
}

const top: InkPoint[] = [
  [10, 10, 0.5],
  [100, 10, 0.5],
];
const bottom: InkPoint[] = [
  [10, 200, 0.5],
  [100, 200, 0.5],
];
const twoLines = draw(draw(emptyInk, top), bottom);
const [topLine, bottomLine] = twoLines.strokes;

describe("scratchpad selection", () => {
  it("picks the stroke under a press, ready to move it", () => {
    const ink = pressSelect(twoLines, [50, 12, 0.5], false);

    expect(ink.selectedIds).toEqual([topLine.id]);
    expect(ink.marquee).toBeNull();
  });

  it("adds a stroke to the selection with Shift", () => {
    const first = endPress(pressSelect(twoLines, [50, 10, 0.5], false));
    const ink = pressSelect(first, [50, 200, 0.5], true);

    expect(ink.selectedIds).toEqual([topLine.id, bottomLine.id]);
  });

  it("selects the strokes a selection box reaches and nothing else", () => {
    const ink = pressSelect(twoLines, [0, 0, 0.5], false);
    const boxed = endPress(dragSelect(ink, [0, 0, 0.5], [60, 60, 0.5]));

    expect(boxed.selectedIds).toEqual([topLine.id]);
    expect(boxed.marquee).toBeNull();
  });

  it("moves the selected strokes as one undo step", () => {
    const origin: InkPoint = [50, 10, 0.5];
    const picked = pressSelect(twoLines, origin, false);
    const moved = endPress(
      dragSelect(
        dragSelect(picked, origin, [55, 15, 0.5]),
        origin,
        [70, 40, 0.5],
      ),
    );

    expect(moved.strokes[0].points[0]).toEqual([30, 40, 0.5]);
    expect(moved.strokes[1].points).toEqual(bottom);
    expect(undoInk(moved).strokes).toEqual(twoLines.strokes);
  });

  it("deletes only the selection, and undo brings it back", () => {
    const picked = endPress(pressSelect(twoLines, [50, 10, 0.5], false));
    const deleted = deleteSelection(picked);

    expect(deleted.strokes.map((stroke) => stroke.id)).toEqual([bottomLine.id]);
    expect(undoInk(deleted).strokes).toEqual(twoLines.strokes);
  });

  it("waits for a drag to end before deleting, so nothing comes back", () => {
    const origin: InkPoint = [50, 10, 0.5];
    const dragging = pressSelect(twoLines, origin, false);
    const moved = dragSelect(deleteSelection(dragging), origin, [60, 20, 0.5]);

    expect(moved.strokes).toHaveLength(2);
    expect(undoInk(endPress(moved)).strokes).toEqual(twoLines.strokes);
  });
});
