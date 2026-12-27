import type { OcclusionBox } from "@/features/flashcards/image-occlusion";

const EDGE_GAP = 8;
/** Leaves the resize grips free. */
const AREA_GAP = 16;

interface Size {
  width: number;
  height: number;
}

/**
 * Where a floating bar goes, in pixels of the stage it stays inside: over the
 * selection, or whichever other side covers it and its neighbours the least.
 *
 * @example barPosition({ width: 80, height: 36 }, stageSize, selection, neighbours);
 */
export function barPosition(
  bar: Size,
  stage: Size,
  selection: OcclusionBox,
  others: OcclusionBox[],
): { left: number; top: number } {
  const { x, y, width, height } = selection;
  const centerX = x + (width - bar.width) / 2;
  const centerY = y + (height - bar.height) / 2;
  const inside = (value: number, size: number, space: number) =>
    Math.max(EDGE_GAP, Math.min(value, space - size - EDGE_GAP));
  const sides = [
    { left: centerX, top: y - bar.height - AREA_GAP },
    { left: centerX, top: y + height + AREA_GAP },
    { left: x + width + AREA_GAP, top: centerY },
    { left: x - bar.width - AREA_GAP, top: centerY },
  ].map(({ left, top }) => ({
    left: inside(left, bar.width, stage.width),
    top: inside(top, bar.height, stage.height),
  }));
  const covered = ({ left, top }: { left: number; top: number }) => {
    // Not spread: the sizes of a DOMRect are getters.
    const placed = { x: left, y: top, width: bar.width, height: bar.height };
    return [selection, ...others].reduce(
      (total, box) => total + overlap(placed, box),
      0,
    );
  };
  return sides.reduce((best, side) =>
    covered(side) < covered(best) ? side : best,
  );
}

function overlap(a: OcclusionBox, b: OcclusionBox): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}
