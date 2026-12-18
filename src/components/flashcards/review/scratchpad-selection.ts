import {
  commitInk,
  type InkPoint,
  type InkRect,
  type InkState,
  type InkStroke,
  isGestureActive,
  strokeTouches,
} from "@/components/flashcards/review/scratchpad-ink";

/** How close, in px, a press must land to a stroke to pick it. */
const PICK_RADIUS = 8;
/** Slack around the selection box that still counts as grabbing it. */
const SELECTION_PADDING = 6;

/**
 * Handles a select-tool press. Pressing the selection or a stroke grabs it to
 * move (Shift adds or removes the stroke instead); pressing empty space starts
 * a selection box.
 */
export function pressSelect(
  state: InkState,
  point: InkPoint,
  additive: boolean,
): InkState {
  const box = selectionBox(state);
  if (!additive && box && contains(box, point)) {
    return { ...state, gestureBase: state.strokes };
  }
  const hit = state.strokes.findLast((stroke) =>
    strokeTouches(stroke, [point], PICK_RADIUS),
  );
  if (!hit) {
    return { ...state, selectedIds: [], marquee: rectBetween(point, point) };
  }
  const selectedIds = additive ? toggleId(state.selectedIds, hit.id) : [hit.id];
  return { ...state, selectedIds, gestureBase: state.strokes };
}

/** Drags what the press started: the selection box, or the selection itself. */
export function dragSelect(
  state: InkState,
  origin: InkPoint,
  point: InkPoint,
): InkState {
  return state.marquee
    ? dragMarquee(state, origin, point)
    : moveSelection(state, point[0] - origin[0], point[1] - origin[1]);
}

/** Selects every stroke with a point inside the box from `origin` to `point`. */
function dragMarquee(
  state: InkState,
  origin: InkPoint,
  point: InkPoint,
): InkState {
  const marquee = rectBetween(origin, point);
  return {
    ...state,
    marquee,
    selectedIds: state.strokes
      .filter((stroke) => stroke.points.some((p) => contains(marquee, p)))
      .map((stroke) => stroke.id),
  };
}

/** Offsets the selection by the drag so far, from where the gesture began. */
function moveSelection(state: InkState, dx: number, dy: number): InkState {
  const base = state.gestureBase;
  if (!base) return state;
  const selected = new Set(state.selectedIds);
  return {
    ...state,
    strokes: base.map((stroke) =>
      selected.has(stroke.id) ? translate(stroke, dx, dy) : stroke,
    ),
  };
}

export function deleteSelection(state: InkState): InkState {
  if (state.selectedIds.length === 0 || isGestureActive(state)) return state;
  const selected = new Set(state.selectedIds);
  return {
    ...commitInk(
      state,
      state.strokes,
      state.strokes.filter((stroke) => !selected.has(stroke.id)),
    ),
    selectedIds: [],
  };
}

export function clearSelection(state: InkState): InkState {
  return state.selectedIds.length === 0 ? state : { ...state, selectedIds: [] };
}

/**
 * The box drawn around the selected strokes, padded so thin strokes stay
 * inside it, or null when nothing is selected.
 */
export function selectionBox(state: InkState): InkRect | null {
  const selected = new Set(state.selectedIds);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of state.strokes) {
    if (!selected.has(stroke.id)) continue;
    for (const [x, y] of stroke.points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (minX === Infinity) return null;
  return {
    x: minX - SELECTION_PADDING,
    y: minY - SELECTION_PADDING,
    width: maxX - minX + SELECTION_PADDING * 2,
    height: maxY - minY + SELECTION_PADDING * 2,
  };
}

function translate(stroke: InkStroke, dx: number, dy: number): InkStroke {
  return {
    ...stroke,
    points: stroke.points.map(([x, y, pressure]) => [x + dx, y + dy, pressure]),
  };
}

function toggleId(ids: readonly number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

function rectBetween([ax, ay]: InkPoint, [bx, by]: InkPoint): InkRect {
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    width: Math.abs(bx - ax),
    height: Math.abs(by - ay),
  };
}

function contains(rect: InkRect, [x, y]: InkPoint): boolean {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}
