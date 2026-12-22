import type { Concept } from "@/features/concept-maps/contract";

interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

/** Stands in for a concept's real size until the browser has measured it. */
export const CONCEPT_BOX = { width: 160, height: 44 };

/** A side of a concept that another one can grow from. */
export type Side = "top" | "right" | "bottom" | "left";

/**
 * How far a concept grown from a side lands, leaving room for the link's
 * words, and which way it steps when another concept is already there.
 */
const GROWTH: Record<Side, { offset: Point; step: Point }> = {
  top: { offset: { x: 0, y: -140 }, step: { x: 200, y: 0 } },
  right: { offset: { x: 280, y: 0 }, step: { x: 0, y: 90 } },
  bottom: { offset: { x: 0, y: 140 }, step: { x: 200, y: 0 } },
  left: { offset: { x: -280, y: 0 }, step: { x: 0, y: 90 } },
};

/** How far a link bows when another one runs the opposite way. */
const BOW = 48;
/** How far along a bowed link its words sit, clear of the opposite link's. */
const BOWED_WORDS_AT = 0.35;

function center({ x, y, width, height }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

/** Where the line from the box's center to `target` leaves the box. */
function borderPoint(box: Box, target: Point): Point {
  const { x, y } = center(box);
  const dx = target.x - x;
  const dy = target.y - y;
  const reach = Math.min(
    dx ? box.width / 2 / Math.abs(dx) : 1,
    dy ? box.height / 2 / Math.abs(dy) : 1,
    1,
  );
  return { x: x + dx * reach, y: y + dy * reach };
}

/**
 * A link's line between the borders of two concepts, and the point its words
 * sit on. Links in both directions bow apart so neither hides the other.
 *
 * @example const { path, label } = linkLine(from, to, false);
 */
export function linkLine(
  from: Box,
  to: Box,
  isBowed: boolean,
): { path: string; label: Point } {
  const a = center(from);
  const b = center(to);
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const bow = isBowed ? BOW / length : 0;
  const control = {
    x: (a.x + b.x) / 2 - (b.y - a.y) * bow,
    y: (a.y + b.y) / 2 + (b.x - a.x) * bow,
  };
  const start = borderPoint(from, control);
  const end = borderPoint(to, control);
  // A straight link's words belong midway between the borders, not the centers.
  const middle = isBowed
    ? control
    : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const t = isBowed ? BOWED_WORDS_AT : 0.5;
  const along = (axis: "x" | "y") =>
    (1 - t) ** 2 * start[axis] +
    2 * (1 - t) * t * middle[axis] +
    t ** 2 * end[axis];
  return {
    path: `M ${start.x},${start.y} Q ${middle.x},${middle.y} ${end.x},${end.y}`,
    label: { x: along("x"), y: along("y") },
  };
}

/**
 * The first spot from `start`, going one `step` at a time, that no concept
 * covers.
 *
 * @example const { x, y } = freeSpot(content.concepts, viewportCenter);
 */
export function freeSpot(
  concepts: readonly Concept[],
  start: Point,
  step: Point = GROWTH.bottom.step,
): Point {
  const spot = { x: start.x, y: start.y };
  while (
    concepts.some(
      ({ x, y }) =>
        Math.abs(x - spot.x) < CONCEPT_BOX.width &&
        Math.abs(y - spot.y) < CONCEPT_BOX.height,
    )
  ) {
    spot.x += step.x;
    spot.y += step.y;
  }
  return spot;
}

/** Where a concept grown from a side of another goes: beside its siblings. */
export function linkedSpot(
  concepts: readonly Concept[],
  from: Concept,
  side: Side,
): Point {
  const { offset, step } = GROWTH[side];
  return freeSpot(
    concepts,
    { x: from.x + offset.x, y: from.y + offset.y },
    step,
  );
}
