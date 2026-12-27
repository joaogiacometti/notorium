import type {
  OcclusionArea,
  OcclusionBox,
} from "@/features/flashcards/image-occlusion";

// Everything here is in fractions of the picture's width and height, so a
// card looks the same at every size.

export interface Point {
  x: number;
  y: number;
}

/** The edges and corners a resize drags, by compass; corners come last, on top. */
export const HANDLES = ["n", "e", "s", "w", "nw", "ne", "sw", "se"] as const;

export type Handle = (typeof HANDLES)[number];

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * The box a drag from one point to another draws, kept inside the picture.
 *
 * @example boxBetween({ x: 0.5, y: 0.5 }, { x: 0.2, y: 0.9 });
 */
export function boxBetween(from: Point, to: Point): OcclusionBox {
  const left = clamp(Math.min(from.x, to.x), 0, 1);
  const top = clamp(Math.min(from.y, to.y), 0, 1);
  return {
    x: left,
    y: top,
    width: clamp(Math.max(from.x, to.x), 0, 1) - left,
    height: clamp(Math.max(from.y, to.y), 0, 1) - top,
  };
}

/** Boxes of several hidden areas, by the part that asks them. */
export type BoxesByPart = ReadonlyMap<number, OcclusionBox[]>;

/**
 * The boxes of the given areas, as a move or a resize starts from them.
 *
 * @example boxesOf(areas, selected);
 */
export function boxesOf(areas: OcclusionArea[], parts: number[]): BoxesByPart {
  return new Map(
    areas
      .filter(({ part }) => parts.includes(part))
      .map(({ part, boxes }) => [part, boxes]),
  );
}

/** The smallest box around several, e.g. a whole selection. */
export function boxAround(boxes: OcclusionBox[]): OcclusionBox {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

export function reshapeBoxes(
  boxes: BoxesByPart,
  reshape: (box: OcclusionBox, index: number) => OcclusionBox,
): BoxesByPart {
  return new Map(
    [...boxes].map(([part, own]) => [part, own.map(reshape)] as const),
  );
}

/**
 * A move that keeps the boxes in formation: it stops for all of them when the
 * first one reaches the edge of the picture.
 *
 * @example reshapeBoxes(boxes, moveTogether(boxes, { x: 0.1, y: 0 }));
 */
export function moveTogether(
  boxes: BoxesByPart,
  by: Point,
): (box: OcclusionBox) => OcclusionBox {
  const all = boxAround([...boxes.values()].flat());
  const x = clamp(by.x, -all.x, Math.max(1 - all.x - all.width, -all.x));
  const y = clamp(by.y, -all.y, Math.max(1 - all.y - all.height, -all.y));
  return (box) => ({
    ...box,
    x: clamp(box.x + x, 0, 1 - box.width),
    y: clamp(box.y + y, 0, 1 - box.height),
  });
}

/**
 * Drag an edge or a corner of a box while the opposite one stays. The box
 * never turns inside out or gets smaller than `min`.
 *
 * @example resizeBox(box, "se", { x: 0.1, y: 0 }, { x: 0.01, y: 0.01 });
 */
export function resizeBox(
  box: OcclusionBox,
  handle: Handle,
  by: Point,
  min: Point,
): OcclusionBox {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const minWidth = Math.min(min.x, box.width);
  const minHeight = Math.min(min.y, box.height);
  const next = { ...box };
  if (handle.endsWith("w")) {
    next.x = clamp(box.x + by.x, 0, right - minWidth);
    next.width = right - next.x;
  } else if (handle.endsWith("e"))
    next.width = clamp(box.width + by.x, minWidth, 1 - box.x);
  if (handle.startsWith("n")) {
    next.y = clamp(box.y + by.y, 0, bottom - minHeight);
    next.height = bottom - next.y;
  } else if (handle.startsWith("s"))
    next.height = clamp(box.height + by.y, minHeight, 1 - box.y);
  return next;
}
