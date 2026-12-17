"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  clearInk,
  emptyInk,
  endPress,
  eraseAt,
  extendStroke,
  type InkPoint,
  type InkState,
  redoInk,
  startErase,
  startStroke,
  undoInk,
} from "@/components/flashcards/review/scratchpad-ink";
import {
  getScratchpadKeyAction,
  type ScratchpadKeyAction,
} from "@/components/flashcards/review/scratchpad-keys";
import {
  clearSelection,
  deleteSelection,
  dragSelect,
  pressSelect,
} from "@/components/flashcards/review/scratchpad-selection";
import type { ReviewScratchpadControls } from "@/components/flashcards/review/use-review-scratchpad";
import {
  closestFromTarget,
  isActivatableTarget,
  isEditableTarget,
} from "@/lib/shortcuts/event-target";
import { isOverlayActive } from "@/lib/shortcuts/overlays";

const SURFACE_SELECTOR = "[data-review-session]";
// Besides controls and fields, presses on these stay theirs.
const NO_INK_SELECTOR = "[data-scratchpad-toolbar], [data-study-assistant]";

// The barrel button (2) and the eraser end (32) of a pen both erase.
const PEN_ERASER_BUTTONS = 2 | 32;

interface Gesture {
  pointerId: number;
  kind: "draw" | "erase" | "select";
  origin: InkPoint;
}

/**
 * The scratchpad's ink, driven by pointer presses on the review page (ink,
 * selections, and moves) and by the scratchpad's own keys.
 *
 * @example const [ink, setInk] = useScratchpadInput(controls, keysEnabled);
 */
export function useScratchpadInput(
  controls: ReviewScratchpadControls,
  /** Off while a dialog or the shortcuts help owns the keyboard. */
  keysEnabled: boolean,
) {
  const [ink, setInk] = useState(emptyInk);
  const gestureRef = useRef<Gesture | null>(null);
  // Where click events carry no pointerType (older Safari), palm rejection
  // falls back to the last press.
  const lastPointerTypeRef = useRef("");

  const finishGesture = () => {
    gestureRef.current = null;
    setInk(endPress);
  };

  const handlePointerDown = useEffectEvent((event: PointerEvent) => {
    lastPointerTypeRef.current = event.pointerType;
    if (!isDrawingSurface(event.target)) return;
    if (event.pointerType === "touch" && controls.penSeen) return;
    // One gesture at a time: a second finger or a palm must not cut into the
    // first. A pen or mouse takes over, since it also stands for a lost release.
    if (gestureRef.current) {
      if (event.pointerType === "touch") return;
      finishGesture();
    }
    const isPen = event.pointerType === "pen";
    const penEraser = isPen && (event.buttons & PEN_ERASER_BUTTONS) !== 0;
    if (event.button !== 0 && !penEraser) return;

    // Keeps the press from selecting text. It still leaves a focused control,
    // as a press on the page would, so Space reveals the answer instead of
    // pressing the Draw button again.
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (isPen) controls.markPenSeen();
    const point = toInkPoint(event);
    const start = (kind: Gesture["kind"]) => {
      gestureRef.current = { pointerId: event.pointerId, kind, origin: point };
    };

    if (penEraser || controls.tool === "eraser") {
      start("erase");
      setInk((current) => eraseAt(startErase(current), point));
    } else if (controls.tool === "select") {
      start("select");
      setInk((current) => pressSelect(current, point, event.shiftKey));
    } else {
      start("draw");
      setInk((current) => startStroke(current, point, !isPen));
    }
  });

  const handlePointerMove = useEffectEvent((event: PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const points = getMovePoints(event);
    setInk((current) => {
      if (gesture.kind === "draw") return extendStroke(current, points);
      if (gesture.kind === "erase") return points.reduce(eraseAt, current);
      return dragSelect(current, gesture.origin, points[points.length - 1]);
    });
  });

  const handlePointerEnd = useEffectEvent((event: PointerEvent) => {
    if (gestureRef.current?.pointerId === event.pointerId) finishGesture();
  });

  // Palm rejection reaches the page's controls too: once a pen has drawn, a
  // resting palm must not grade or close anything.
  const handleClick = useEffectEvent((event: MouseEvent) => {
    const pointerType =
      ("pointerType" in event && event.pointerType) ||
      lastPointerTypeRef.current;
    // A keyboard click (detail 0) is never a palm.
    if (
      controls.penSeen &&
      event.detail > 0 &&
      pointerType === "touch" &&
      closestFromTarget(event.target, SURFACE_SELECTOR)
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  // A pen's barrel button reports a right click.
  const handleContextMenu = useEffectEvent((event: MouseEvent) => {
    if (gestureRef.current || isDrawingSurface(event.target)) {
      event.preventDefault();
    }
  });

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      !keysEnabled ||
      event.defaultPrevented ||
      event.repeat ||
      isOverlayActive(event.target) ||
      isEditableTarget(event.target)
    ) {
      return;
    }
    const hasSelection =
      controls.tool === "select" && ink.selectedIds.length > 0;
    const action = getScratchpadKeyAction(event, hasSelection);
    if (!action) return;
    // Also keeps Esc from exiting review while it only clears a selection.
    event.preventDefault();
    if (action.type === "tool") controls.setTool(action.tool);
    else setInk(inkKeyActions[action.type]);
  });

  useEffect(() => {
    // Capture runs before the review page's own keys and clicks.
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    document.addEventListener("pointerdown", handlePointerDown, options);
    document.addEventListener("pointermove", handlePointerMove, options);
    document.addEventListener("pointerup", handlePointerEnd, options);
    document.addEventListener("pointercancel", handlePointerEnd, options);
    document.addEventListener("click", handleClick, options);
    document.addEventListener("contextmenu", handleContextMenu, options);
    document.addEventListener("keydown", handleKeyDown, options);
    return () => listeners.abort();
  }, []);

  return [ink, setInk] as const;
}

const inkKeyActions: Record<
  Exclude<ScratchpadKeyAction["type"], "tool">,
  (ink: InkState) => InkState
> = {
  undo: undoInk,
  redo: redoInk,
  clear: clearInk,
  deleteSelection,
  deselect: clearSelection,
};

function isDrawingSurface(target: EventTarget | null): boolean {
  return (
    closestFromTarget(target, SURFACE_SELECTOR) !== null &&
    !isActivatableTarget(target) &&
    !isEditableTarget(target) &&
    closestFromTarget(target, NO_INK_SELECTOR) === null
  );
}

function toInkPoint(event: PointerEvent): InkPoint {
  // Mouse and touch report a flat 0.5 (or 0); the stroke simulates pressure.
  const pressure = event.pointerType === "pen" ? event.pressure || 0.5 : 0.5;
  return [event.clientX, event.clientY, pressure];
}

function getMovePoints(event: PointerEvent): InkPoint[] {
  // Coalesced events keep fast pen strokes smooth between animation frames.
  const coalesced =
    typeof event.getCoalescedEvents === "function"
      ? event.getCoalescedEvents()
      : [];
  return (coalesced.length > 0 ? coalesced : [event]).map(toInkPoint);
}
