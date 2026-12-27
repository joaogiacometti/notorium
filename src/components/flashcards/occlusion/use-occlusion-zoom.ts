"use client";

import {
  type PointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Point } from "@/components/flashcards/occlusion/occlusion-geometry";

const MAX_ZOOM = 5;
const WHEEL_SPEED = 0.0025;

/** A spot of the picture, in fractions of it, that belongs at a screen point. */
interface Anchor {
  on: Point;
  at: Point;
}

interface Pinch {
  on: Point;
  distance: number;
  zoom: number;
}

/**
 * Zoom for a picture inside a scroller, where 1 shows all of it: by button,
 * with Ctrl and the wheel, or by pinching, which also moves it. What is under
 * the pointer stays under it.
 *
 * @example const { zoom, zoomBy, resetZoom, pinchHandlers } = useOcclusionZoom(scrollerRef, pictureRef);
 */
export function useOcclusionZoom(
  scrollerRef: RefObject<HTMLElement | null>,
  pictureRef: RefObject<HTMLElement | null>,
) {
  const [zoom, setZoom] = useState(1);
  const anchor = useRef<Anchor | null>(null);
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<Pinch | null>(null);

  function keepAnchorInPlace() {
    const scroller = scrollerRef.current;
    const picture = pictureRef.current?.getBoundingClientRect();
    if (!anchor.current || !scroller || !picture) return;
    const { on, at } = anchor.current;
    scroller.scrollLeft += picture.left + on.x * picture.width - at.x;
    scroller.scrollTop += picture.top + on.y * picture.height - at.y;
    anchor.current = null;
  }

  function spotAt(at: Point): Point {
    const picture = pictureRef.current?.getBoundingClientRect();
    if (!picture?.width) return { x: 0.5, y: 0.5 };
    return {
      x: (at.x - picture.left) / picture.width,
      y: (at.y - picture.top) / picture.height,
    };
  }

  function zoomTo(next: number, at: Point, on: Point = spotAt(at)) {
    const clamped = Math.min(Math.max(next, 1), MAX_ZOOM);
    anchor.current = { on, at };
    // Without a new size no layout effect runs, but a pinch may still move.
    if (clamped === zoom) keepAnchorInPlace();
    else setZoom(clamped);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: moves the picture back under the pointer once it has its new size.
  useLayoutEffect(keepAnchorInPlace, [zoom]);

  const handleWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    // The browser would zoom the page.
    event.preventDefault();
    zoomTo(zoom * Math.exp(-event.deltaY * WHEEL_SPEED), {
      x: event.clientX,
      y: event.clientY,
    });
  });
  useEffect(() => {
    const scroller = scrollerRef.current;
    // React's wheel listener is passive and could not stop the page zoom.
    scroller?.addEventListener("wheel", handleWheel, { passive: false });
    return () => scroller?.removeEventListener("wheel", handleWheel);
  }, [scrollerRef]);

  function pinchPoints(): { middle: Point; distance: number } | null {
    const [a, b] = [...touches.current.values()];
    if (!a || !b) return null;
    return {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    };
  }

  function handlePointerDown(event: PointerEvent) {
    if (event.pointerType !== "touch") return;
    touches.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const points = pinchPoints();
    pinch.current = points && {
      on: spotAt(points.middle),
      distance: points.distance,
      zoom,
    };
  }

  function handlePointerMove(event: PointerEvent) {
    if (!touches.current.has(event.pointerId)) return;
    touches.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const points = pinchPoints();
    const start = pinch.current;
    if (points && start)
      zoomTo(
        start.zoom * (points.distance / start.distance),
        points.middle,
        start.on,
      );
  }

  function handlePointerEnd(event: PointerEvent) {
    touches.current.delete(event.pointerId);
    pinch.current = null;
  }

  return {
    zoom,
    canZoomIn: zoom < MAX_ZOOM,
    /** Around the middle of what is in view. */
    zoomBy: (factor: number) => {
      const view = scrollerRef.current?.getBoundingClientRect();
      if (view)
        zoomTo(zoom * factor, {
          x: view.left + view.width / 2,
          y: view.top + view.height / 2,
        });
    },
    resetZoom: () => setZoom(1),
    pinchHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
    },
  };
}
