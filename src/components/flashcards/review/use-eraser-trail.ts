"use client";

import { getStroke } from "perfect-freehand";
import { useEffect, useRef } from "react";
import {
  type InkPoint,
  outlineToSvgPath,
} from "@/components/flashcards/review/scratchpad-ink";
import { REDUCED_MOTION_QUERY } from "@/lib/ui/view-motion";

/** How long each point of the trail lasts, in ms. */
const TRAIL_MS = 200;

type TrailPoint = readonly [x: number, y: number, time: number];

/**
 * A short trail behind the eraser that tapers and fades as it ages, so the
 * pass reads as one motion. It draws straight into its path on each frame
 * instead of through React state, and is off with reduced motion.
 *
 * @example const trail = useEraserTrail(); <path ref={trail.pathRef} />
 */
export function useEraserTrail() {
  const pathRef = useRef<SVGPathElement>(null);
  const pointsRef = useRef<TrailPoint[]>([]);
  const frameRef = useRef(0);
  // Checked once per pass, not on every move.
  const activeRef = useRef(false);

  const clear = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    pointsRef.current = [];
    pathRef.current?.setAttribute("d", "");
  };

  const draw = () => {
    const now = performance.now();
    const points = pointsRef.current;
    // Points arrive in time order, so the expired ones lead.
    const live = points.findIndex(([, , time]) => now - time < TRAIL_MS);
    points.splice(0, live === -1 ? points.length : live);
    pathRef.current?.setAttribute("d", trailToSvgPath(points, now));
    frameRef.current = points.length >= 2 ? requestAnimationFrame(draw) : 0;
  };

  /** Where the eraser passed since the last call. */
  const push = (points: readonly InkPoint[]) => {
    if (!activeRef.current) return;
    const now = performance.now();
    for (const [x, y] of points) pointsRef.current.push([x, y, now]);
    if (frameRef.current === 0 && pointsRef.current.length >= 2) {
      frameRef.current = requestAnimationFrame(draw);
    }
  };

  /** Begins a new pass at `point`, apart from the last pass's tail. */
  const start = (point: InkPoint) => {
    clear();
    activeRef.current = !window.matchMedia(REDUCED_MOTION_QUERY).matches;
    push([point]);
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    },
    [],
  );

  return { pathRef, start, push, clear };
}

export type EraserTrail = Pick<
  ReturnType<typeof useEraserTrail>,
  "start" | "push" | "clear"
>;

// Newer points are wider: the trail is widest at the eraser and thins to
// nothing as it ages.
function trailToSvgPath(points: readonly TrailPoint[], now: number): string {
  if (points.length < 2) return "";
  const outline = getStroke(
    points.map(([x, y, time]) => [x, y, 1 - (now - time) / TRAIL_MS]),
    {
      size: 6,
      thinning: 1,
      smoothing: 0.5,
      streamline: 0.3,
      simulatePressure: false,
    },
  );
  return outlineToSvgPath(outline);
}
