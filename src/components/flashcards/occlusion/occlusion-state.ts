import {
  type BoxesByPart,
  boxesOf,
  moveTogether,
  reshapeBoxes,
} from "@/components/flashcards/occlusion/occlusion-geometry";
import type {
  OcclusionArea,
  OcclusionBox,
} from "@/features/flashcards/image-occlusion";
import { LIMITS } from "@/lib/config/limits";

const HISTORY_MAX = 100;

export interface OcclusionState {
  areas: OcclusionArea[];
  past: OcclusionArea[][];
  future: OcclusionArea[][];
  /** The parts of the selected areas. */
  selected: number[];
  /** Changes with the same gesture in a row are a single undo step. */
  gesture: string | null;
  /** The highest part ever given out, so a new area never takes a deleted one's. */
  lastPart: number;
}

export type OcclusionAction =
  | { type: "add"; box: OcclusionBox }
  | {
      type: "reshape";
      boxes: BoxesByPart;
      gesture: string;
    }
  | { type: "duplicate" }
  /** Ask the selected areas together, or apart again once they are. */
  | { type: "regroup" }
  | { type: "remove"; parts: number[] }
  | { type: "select"; parts: number[] }
  | { type: "undo" }
  | { type: "redo" };

export function createOcclusionState(
  areas: OcclusionArea[],
  lastPart = 0,
): OcclusionState {
  return {
    areas,
    past: [],
    future: [],
    selected: [],
    gesture: null,
    lastPart: Math.max(lastPart, ...areas.map(({ part }) => part)),
  };
}

function change(
  state: OcclusionState,
  areas: OcclusionArea[],
  gesture: string | null = null,
): OcclusionState {
  if (gesture && gesture === state.gesture) return { ...state, areas };
  return {
    ...state,
    areas,
    past: [...state.past, state.areas].slice(-HISTORY_MAX),
    future: [],
    gesture,
    lastPart: Math.max(state.lastPart, ...areas.map(({ part }) => part)),
  };
}

export function canAdd({ areas, lastPart }: OcclusionState): boolean {
  return (
    areas.length < LIMITS.flashcardPartsMax &&
    lastPart < LIMITS.flashcardPartNumberMax
  );
}

function add(state: OcclusionState, box: OcclusionBox): OcclusionState {
  if (!canAdd(state)) return state;
  const part = state.lastPart + 1;
  return {
    ...change(state, [...state.areas, { part, boxes: [box] }]),
    selected: [part],
  };
}

export function canMerge({ areas, selected }: OcclusionState): boolean {
  const boxes = areas
    .filter(({ part }) => selected.includes(part))
    .reduce((count, area) => count + area.boxes.length, 0);
  return selected.length > 1 && boxes <= LIMITS.occlusionBoxesPerAreaMax;
}

/** Ask the selected areas as one. The first keeps its schedule. */
function merge(state: OcclusionState): OcclusionState {
  const chosen = state.areas.filter(({ part }) =>
    state.selected.includes(part),
  );
  const merged: OcclusionArea = {
    part: chosen[0].part,
    boxes: chosen.flatMap(({ boxes }) => boxes),
  };
  return {
    ...change(
      state,
      state.areas.flatMap((area) => {
        if (area.part === merged.part) return [merged];
        return state.selected.includes(area.part) ? [] : [area];
      }),
    ),
    selected: [merged.part],
  };
}

export function canSplit({
  areas,
  selected,
  lastPart,
}: OcclusionState): boolean {
  const chosen = areas.filter(({ part }) => selected.includes(part));
  const added = chosen.reduce((sum, { boxes }) => sum + boxes.length - 1, 0);
  return (
    added > 0 &&
    areas.length + added <= LIMITS.flashcardPartsMax &&
    lastPart + added <= LIMITS.flashcardPartNumberMax
  );
}

/** Ask every box of the selected areas on its own again. */
function split(state: OcclusionState): OcclusionState {
  if (!canSplit(state)) return state;
  let { lastPart } = state;
  const selected: number[] = [];
  const areas = state.areas.flatMap((area) => {
    if (!state.selected.includes(area.part)) return [area];
    return area.boxes.map((box, index) => {
      // The first box keeps the question, and so its progress.
      const part = index === 0 ? area.part : ++lastPart;
      selected.push(part);
      return { part, boxes: [box] };
    });
  });
  return { ...change(state, areas), selected };
}

export function canDuplicate({
  areas,
  selected,
  lastPart,
}: OcclusionState): boolean {
  return (
    areas.length + selected.length <= LIMITS.flashcardPartsMax &&
    lastPart + selected.length <= LIMITS.flashcardPartNumberMax
  );
}

const DUPLICATE_OFFSET = { x: 0.03, y: 0.03 };

/** Copy the selected areas next to themselves, each a new question. */
function duplicate(state: OcclusionState): OcclusionState {
  if (state.selected.length === 0 || !canDuplicate(state)) return state;
  const boxes = boxesOf(state.areas, state.selected);
  const moved = reshapeBoxes(boxes, moveTogether(boxes, DUPLICATE_OFFSET));
  const copies = [...moved.values()].map((own, index) => ({
    part: state.lastPart + 1 + index,
    boxes: own,
  }));
  return {
    ...change(state, [...state.areas, ...copies]),
    selected: copies.map(({ part }) => part),
  };
}

function timeTravel(
  state: OcclusionState,
  areas: OcclusionArea[] | undefined,
  history: Pick<OcclusionState, "past" | "future">,
): OcclusionState {
  if (!areas) return state;
  return { ...state, ...history, areas, selected: [], gesture: null };
}

/**
 * Every change to the hidden areas of a picture, with undo and redo.
 *
 * @example occlusionReducer(state, { type: "remove", parts: state.selected });
 */
export function occlusionReducer(
  state: OcclusionState,
  action: OcclusionAction,
): OcclusionState {
  const { areas, past, future } = state;
  switch (action.type) {
    case "add":
      return add(state, action.box);
    case "reshape":
      return change(
        state,
        areas.map((area) => {
          const boxes = action.boxes.get(area.part);
          return boxes ? { ...area, boxes } : area;
        }),
        action.gesture,
      );
    case "duplicate":
      return duplicate(state);
    case "regroup":
      return canMerge(state) ? merge(state) : split(state);
    case "remove":
      return {
        ...change(
          state,
          areas.filter(({ part }) => !action.parts.includes(part)),
        ),
        selected: state.selected.filter((part) => !action.parts.includes(part)),
      };
    case "select":
      return { ...state, selected: action.parts, gesture: null };
    case "undo":
      return timeTravel(state, past.at(-1), {
        past: past.slice(0, -1),
        future: [areas, ...future],
      });
    case "redo":
      return timeTravel(state, future[0], {
        past: [...past, areas],
        future: future.slice(1),
      });
  }
}
