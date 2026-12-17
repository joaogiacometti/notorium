import { getStroke } from "perfect-freehand";

/** Viewport x, y, and pen pressure (0–1). */
export type InkPoint = readonly [x: number, y: number, pressure: number];

export interface InkStroke {
  id: number;
  points: readonly InkPoint[];
  /** Mouse and touch report no real pressure, so the stroke fakes it from speed. */
  simulatePressure: boolean;
}

type Strokes = readonly InkStroke[];

/**
 * The scratchpad's ink for one card. Each finished stroke, eraser gesture,
 * move, deletion, or clear is one undo step.
 */
export interface InkState {
  strokes: Strokes;
  /** The stroke being drawn, committed on pointer up. */
  draft: InkStroke | null;
  /**
   * The strokes before the current eraser or move gesture, so the whole
   * gesture undoes as one step.
   */
  gestureBase: Strokes | null;
  selectedIds: readonly number[];
  /** The selection box being dragged with the select tool. */
  marquee: InkRect | null;
  past: readonly Strokes[];
  future: readonly Strokes[];
  nextId: number;
}

export interface InkRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const emptyInk: InkState = {
  strokes: [],
  draft: null,
  gestureBase: null,
  selectedIds: [],
  marquee: null,
  past: [],
  future: [],
  nextId: 1,
};

/** How close, in px, the eraser must pass to a stroke to remove it. */
const ERASER_RADIUS = 10;

/** Replaces the strokes as one undo step. */
export function commitInk(
  state: InkState,
  previous: Strokes,
  next: Strokes,
): InkState {
  return {
    ...state,
    strokes: next,
    past: [...state.past, previous],
    future: [],
  };
}

export function startStroke(
  state: InkState,
  point: InkPoint,
  simulatePressure: boolean,
): InkState {
  return {
    ...state,
    draft: { id: state.nextId, points: [point], simulatePressure },
    selectedIds: [],
    nextId: state.nextId + 1,
  };
}

export function extendStroke(
  state: InkState,
  points: readonly InkPoint[],
): InkState {
  if (!state.draft || points.length === 0) return state;
  return {
    ...state,
    draft: { ...state.draft, points: [...state.draft.points, ...points] },
  };
}

export function endStroke(state: InkState): InkState {
  if (!state.draft) return state;
  return {
    ...commitInk(state, state.strokes, [...state.strokes, state.draft]),
    draft: null,
  };
}

export function startErase(state: InkState): InkState {
  return { ...state, gestureBase: state.strokes, selectedIds: [] };
}

/** Removes every stroke the eraser touches at `point`. */
export function eraseAt(state: InkState, point: InkPoint): InkState {
  if (!state.gestureBase) return state;
  const kept = state.strokes.filter(
    (stroke) => !strokeTouches(stroke, point, ERASER_RADIUS),
  );
  return kept.length === state.strokes.length
    ? state
    : { ...state, strokes: kept };
}

/** Ends an eraser or move gesture, committing it if it changed anything. */
export function endGesture(state: InkState): InkState {
  const base = state.gestureBase;
  if (!base) return state;
  const ended = { ...state, gestureBase: null };
  return base === state.strokes ? ended : commitInk(ended, base, state.strokes);
}

/**
 * A stroke, eraser, or move is under way. Undo, redo, clear, and delete wait
 * for it, or the gesture would bring back what they removed.
 */
export function isGestureActive(state: InkState): boolean {
  return state.draft !== null || state.gestureBase !== null;
}

/** Ends whatever a press started: a stroke, an eraser pass, a move, or a box. */
export function endPress(state: InkState): InkState {
  if (state.draft) return endStroke(state);
  return endGesture({ ...state, marquee: null });
}

export function clearInk(state: InkState): InkState {
  if (state.strokes.length === 0 || isGestureActive(state)) return state;
  return { ...commitInk(state, state.strokes, []), selectedIds: [] };
}

export function undoInk(state: InkState): InkState {
  const previous = state.past.at(-1);
  if (!previous || isGestureActive(state)) return state;
  return {
    ...state,
    selectedIds: [],
    strokes: previous,
    past: state.past.slice(0, -1),
    future: [state.strokes, ...state.future],
  };
}

export function redoInk(state: InkState): InkState {
  const [next, ...rest] = state.future;
  if (!next || isGestureActive(state)) return state;
  return {
    ...state,
    selectedIds: [],
    strokes: next,
    past: [...state.past, state.strokes],
    future: rest,
  };
}

export function strokeTouches(
  stroke: InkStroke,
  [x, y]: InkPoint,
  radius: number,
): boolean {
  const { points } = stroke;
  if (points.length === 1) {
    return Math.hypot(points[0][0] - x, points[0][1] - y) <= radius;
  }
  for (let index = 1; index < points.length; index += 1) {
    if (distanceToSegment(x, y, points[index - 1], points[index]) <= radius) {
      return true;
    }
  }
  return false;
}

function distanceToSegment(
  x: number,
  y: number,
  [ax, ay]: InkPoint,
  [bx, by]: InkPoint,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSquared),
        );
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

/**
 * The filled outline of a stroke as an SVG path. Pen strokes thin and thicken
 * with pressure.
 */
export function strokeToSvgPath(stroke: InkStroke, complete = true): string {
  // getStroke only reads its points, so the readonly tuples go in uncopied.
  const outline = getStroke(stroke.points as unknown as number[][], {
    size: 4,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.4,
    simulatePressure: stroke.simulatePressure,
    last: complete,
  });
  return outlineToPath(outline);
}

// Quadratic curves through the outline's midpoints, as perfect-freehand's
// documentation recommends for smooth edges.
function outlineToPath(outline: number[][]): string {
  if (outline.length < 2) return "";
  const parts = [`M ${format(outline[0][0])} ${format(outline[0][1])} Q`];
  for (let index = 0; index < outline.length; index += 1) {
    const [x0, y0] = outline[index];
    const [x1, y1] = outline[(index + 1) % outline.length];
    parts.push(
      `${format(x0)} ${format(y0)} ${format((x0 + x1) / 2)} ${format((y0 + y1) / 2)}`,
    );
  }
  parts.push("Z");
  return parts.join(" ");
}

function format(value: number): string {
  return value.toFixed(2);
}
