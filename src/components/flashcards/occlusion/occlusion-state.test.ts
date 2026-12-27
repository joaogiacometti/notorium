import { describe, expect, it } from "vitest";
import {
  canAdd,
  canDuplicate,
  canMerge,
  canSplit,
  createOcclusionState,
  type OcclusionAction,
  type OcclusionState,
  occlusionReducer,
} from "@/components/flashcards/occlusion/occlusion-state";
import { LIMITS } from "@/lib/config/limits";
import { testArea } from "@/test/occlusion";

const box = { x: 0.5, y: 0.5, width: 0.1, height: 0.1 };

function apply(
  state: OcclusionState,
  ...actions: OcclusionAction[]
): OcclusionState {
  return actions.reduce(occlusionReducer, state);
}

const parts = ({ areas }: OcclusionState) => areas.map(({ part }) => part);

describe("occlusionReducer", () => {
  it("never gives a new area the number of a removed one", () => {
    const state = createOcclusionState([testArea(1), testArea(2)]);

    const next = apply(
      state,
      { type: "remove", parts: [2] },
      { type: "add", box },
    );

    expect(parts(next)).toEqual([1, 3]);
    expect(next.selected).toEqual([3]);

    // Areas 2 to 5 were removed in earlier edits.
    const reopened = createOcclusionState([testArea(1)], 5);
    expect(parts(apply(reopened, { type: "add", box }))).toEqual([1, 6]);
  });

  it("stops adding areas at the limit", () => {
    const max = LIMITS.flashcardPartsMax;
    const full = createOcclusionState(
      Array.from({ length: max }, (_, index) => testArea(index + 1)),
    );
    expect(apply(full, { type: "add", box })).toBe(full);
  });

  it("stops numbering new areas at the part-number limit", () => {
    const atLimit = createOcclusionState(
      [testArea(1, { boxes: [box, { ...box, x: 0.2 }] })],
      LIMITS.flashcardPartNumberMax,
    );
    const selected = apply(atLimit, { type: "select", parts: [1] });

    expect(canAdd(selected)).toBe(false);
    expect(canSplit(selected)).toBe(false);
    expect(canDuplicate(selected)).toBe(false);
    expect(apply(selected, { type: "add", box })).toBe(selected);
    expect(apply(selected, { type: "regroup" })).toBe(selected);
    expect(apply(selected, { type: "duplicate" })).toBe(selected);
  });

  it("asks areas together under the first one, and apart again", () => {
    const state = apply(
      createOcclusionState([testArea(1), testArea(2), testArea(3)]),
      { type: "select", parts: [2, 1] },
      { type: "regroup" },
    );

    expect(parts(state)).toEqual([1, 3]);
    expect(state.areas[0].boxes).toHaveLength(2);
    expect(canMerge(state)).toBe(false);
    expect(canSplit(state)).toBe(true);

    const apart = apply(state, { type: "regroup" });
    expect(parts(apart)).toEqual([1, 4, 3]);
    expect(apart.areas.map(({ boxes }) => boxes.length)).toEqual([1, 1, 1]);
  });

  it("copies an area as a question of its own, a little to the side", () => {
    const state = apply(
      createOcclusionState([testArea(1), testArea(2)]),
      { type: "select", parts: [1] },
      { type: "duplicate" },
    );

    expect(parts(state)).toEqual([1, 2, 3]);
    expect(state.selected).toEqual([3]);
    const [original] = testArea(1).boxes;
    const [copy] = state.areas[2].boxes;
    expect(copy).toMatchObject({
      width: original.width,
      height: original.height,
    });
    expect(copy).not.toEqual(original);
  });

  it("undoes a whole drag in one step", () => {
    const start = createOcclusionState([testArea(1)]);
    const dragTo = (x: number): OcclusionAction => ({
      type: "reshape",
      gesture: "drag-1",
      boxes: new Map([[1, [{ ...box, x }]]]),
    });
    const dragged = apply(start, dragTo(0.1), dragTo(0.2), dragTo(0.3));

    const undone = apply(dragged, { type: "undo" });
    expect(undone.areas).toEqual(start.areas);
    expect(apply(undone, { type: "redo" }).areas).toEqual(dragged.areas);
  });

  it("forgets what was undone after a new change", () => {
    const state = apply(
      createOcclusionState([testArea(1)]),
      { type: "remove", parts: [1] },
      { type: "undo" },
      { type: "add", box },
    );

    expect(apply(state, { type: "redo" })).toBe(state);
  });
});
