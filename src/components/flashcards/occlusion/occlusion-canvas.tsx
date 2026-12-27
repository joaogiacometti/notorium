"use client";

import { type PointerEvent, type RefObject, useRef, useState } from "react";
import {
  type BoxesByPart,
  boxBetween,
  boxesOf,
  HANDLES,
  type Handle,
  moveTogether,
  type Point,
  reshapeBoxes,
  resizeBox,
} from "@/components/flashcards/occlusion/occlusion-geometry";
import {
  boxStyle,
  OcclusionPicture,
} from "@/components/flashcards/occlusion/occlusion-picture";
import type {
  OcclusionAction,
  OcclusionState,
} from "@/components/flashcards/occlusion/occlusion-state";
import type {
  ImageOcclusion,
  OcclusionBox,
} from "@/features/flashcards/image-occlusion";
import { closestFromTarget } from "@/lib/shortcuts/event-target";
import { cn } from "@/lib/utils";

// Below this many pixels a drag is a press, and a resize stops.
const MIN_BOX_PX = 10;

type Gesture = {
  from: Point;
  id: string;
  /** What the drag has made of the boxes so far. */
  reshaped?: BoxesByPart;
} & (
  | { kind: "draw" }
  | { kind: "move"; boxes: BoxesByPart; pressed: number }
  | {
      kind: "resize";
      boxes: BoxesByPart;
      index: number;
      handle: Handle;
    }
);

interface OcclusionCanvasProps {
  canvasRef: RefObject<HTMLDivElement | null>;
  image: ImageOcclusion["image"];
  /** A CSS width for the picture. */
  width: string;
  state: OcclusionState;
  dispatch: (action: OcclusionAction) => void;
  /** Shows a step of a drag; the last one is dispatched when the drag ends. */
  preview: (action: OcclusionAction) => void;
}

// Grips lie outside the box, so a small one still has room to be moved by.
const gripPosition: Record<Handle, string> = {
  n: "inset-x-0 -top-2.5 h-3 cursor-ns-resize",
  e: "inset-y-0 -right-2.5 w-3 cursor-ew-resize",
  s: "inset-x-0 -bottom-2.5 h-3 cursor-ns-resize",
  w: "inset-y-0 -left-2.5 w-3 cursor-ew-resize",
  nw: "-top-3.5 -left-3.5 size-6 cursor-nwse-resize",
  ne: "-top-3.5 -right-3.5 size-6 cursor-nesw-resize",
  sw: "-bottom-3.5 -left-3.5 size-6 cursor-nesw-resize",
  se: "-right-3.5 -bottom-3.5 size-6 cursor-nwse-resize",
};

/**
 * The picture an author draws hidden areas on: drag to cover, press to select
 * (Shift adds), drag an area to move it and its edges to resize it. Keys live
 * in `OcclusionField`, since they also act from its toolbars.
 *
 * @example <OcclusionCanvas canvasRef={ref} image={value.image} width="100%" state={state} dispatch={dispatch} preview={preview} />
 */
export function OcclusionCanvas({
  canvasRef,
  image,
  width,
  state,
  dispatch,
  preview,
}: Readonly<OcclusionCanvasProps>) {
  const { areas, selected } = state;
  const [draft, setDraft] = useState<OcclusionBox | null>(null);
  const gesture = useRef<Gesture | null>(null);

  function pointAt(event: PointerEvent): Point {
    const frame = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - frame.left) / frame.width,
      y: (event.clientY - frame.top) / frame.height,
    };
  }

  function minSize(event: PointerEvent): Point {
    const frame = event.currentTarget.getBoundingClientRect();
    return { x: MIN_BOX_PX / frame.width, y: MIN_BOX_PX / frame.height };
  }

  function reshapeTo(boxes: BoxesByPart, id: string): OcclusionAction {
    return { type: "reshape", gesture: id, boxes };
  }

  function endGesture() {
    const ended = gesture.current;
    gesture.current = null;
    setDraft(null);
    if (ended?.reshaped) dispatch(reshapeTo(ended.reshaped, ended.id));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    // A second finger pinches the picture instead.
    if (!event.isPrimary) endGesture();
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    const start = { from: pointAt(event), id: crypto.randomUUID() };
    const box = closestFromTarget(event.target, "[data-part]");
    if (!(box instanceof HTMLElement)) {
      if (!event.shiftKey) dispatch({ type: "select", parts: [] });
      gesture.current = { ...start, kind: "draw" };
      return;
    }

    const part = Number(box.dataset.part);
    const grip = closestFromTarget(event.target, "[data-handle]");
    if (grip instanceof HTMLElement) {
      gesture.current = {
        ...start,
        kind: "resize",
        boxes: boxesOf(areas, [part]),
        index: Number(box.dataset.index),
        handle: grip.dataset.handle as Handle,
      };
      return;
    }
    const isSelected = selected.includes(part);
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      dispatch({
        type: "select",
        parts: isSelected
          ? selected.filter((each) => each !== part)
          : [...selected, part],
      });
      return;
    }
    const moving = isSelected ? selected : [part];
    if (!isSelected) dispatch({ type: "select", parts: moving });
    gesture.current = {
      ...start,
      kind: "move",
      pressed: part,
      boxes: boxesOf(areas, moving),
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || !event.isPrimary) return;
    const point = pointAt(event);
    if (active.kind === "draw") {
      setDraft(boxBetween(active.from, point));
      return;
    }
    // Always from where the gesture started, so a pointer that leaves the
    // picture and comes back finds the box under it again.
    const by = { x: point.x - active.from.x, y: point.y - active.from.y };
    // A press can report a move without going anywhere.
    if (!active.reshaped && by.x === 0 && by.y === 0) return;
    const reshape =
      active.kind === "move"
        ? moveTogether(active.boxes, by)
        : (box: OcclusionBox, index: number) =>
            index === active.index
              ? resizeBox(box, active.handle, by, minSize(event))
              : box;
    active.reshaped = reshapeBoxes(active.boxes, reshape);
    preview(reshapeTo(active.reshaped, active.id));
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || !event.isPrimary) return;
    endGesture();
    if (active.kind === "draw") {
      const box = boxBetween(active.from, pointAt(event));
      const min = minSize(event);
      if (box.width >= min.x && box.height >= min.y)
        dispatch({ type: "add", box });
      return;
    }
    // Pressing one of several selected areas picks it alone.
    if (active.kind === "move" && !active.reshaped && selected.length > 1)
      dispatch({ type: "select", parts: [active.pressed] });
  }

  return (
    <OcclusionPicture image={image} alt="Picture to cover" width={width}>
      {/* biome-ignore lint/a11y/useSemanticElements: a drawing surface, not a set of form fields. */}
      <div
        ref={canvasRef}
        role="group"
        aria-label="Hidden areas on the picture"
        tabIndex={-1}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={endGesture}
        // The press already moved focus here; the default would take it away.
        onMouseDown={(event) => event.preventDefault()}
        className="absolute inset-0 cursor-crosshair touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {areas.flatMap(({ part, boxes }, position) =>
          boxes.map((box, index) => {
            const isSelected = selected.includes(part);
            return (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: an area's boxes have no other identity.
                key={`${part}-${index}`}
                data-part={part}
                data-index={index}
                style={boxStyle(box)}
                className={cn("absolute", isSelected && "z-raised")}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={areaName(position + 1, index, boxes.length)}
                  // Pointers select on press; this is Enter and Space.
                  onClick={(event) => {
                    if (event.detail === 0)
                      dispatch({ type: "select", parts: [part] });
                  }}
                  className={cn(
                    // See-through, so the author can aim at what is under it.
                    "block size-full cursor-move rounded-sm border-2 border-primary bg-primary/40 focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected && "bg-primary/20 outline-2 outline-primary",
                  )}
                />
                {isSelected && selected.length === 1 ? (
                  <Grips />
                ) : (
                  <span
                    aria-hidden
                    // On the corner, off the label the box covers.
                    className="pointer-events-none absolute -top-2.5 -left-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-bold text-primary-foreground tabular-nums"
                  >
                    {position + 1}
                  </span>
                )}
              </div>
            );
          }),
        )}
        {draft ? (
          <div
            style={boxStyle(draft)}
            className="pointer-events-none absolute rounded-sm border-2 border-primary bg-primary/20"
          />
        ) : null}
      </div>
    </OcclusionPicture>
  );
}

function Grips() {
  return HANDLES.map((handle) => (
    <span
      key={handle}
      data-handle={handle}
      className={cn(
        "absolute flex items-center justify-center",
        gripPosition[handle],
      )}
    >
      {handle.length === 2 ? (
        <span className="size-3 rounded-xs border-2 border-primary bg-background" />
      ) : null}
    </span>
  ));
}

function areaName(number: number, index: number, count: number): string {
  const box = count > 1 ? `, box ${index + 1} of ${count}` : "";
  return `Hidden area ${number}${box}`;
}
