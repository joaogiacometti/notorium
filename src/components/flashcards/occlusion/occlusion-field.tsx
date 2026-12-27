"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { OcclusionCanvas } from "@/components/flashcards/occlusion/occlusion-canvas";
import { OcclusionDropzone } from "@/components/flashcards/occlusion/occlusion-dropzone";
import {
  boxesOf,
  moveTogether,
  type Point,
  reshapeBoxes,
  resizeBox,
} from "@/components/flashcards/occlusion/occlusion-geometry";
import {
  createOcclusionState,
  type OcclusionAction,
  occlusionReducer,
} from "@/components/flashcards/occlusion/occlusion-state";
import {
  OcclusionToolbar,
  SelectionToolbar,
} from "@/components/flashcards/occlusion/occlusion-toolbars";
import { useOcclusionUpload } from "@/components/flashcards/occlusion/use-occlusion-upload";
import { useOcclusionZoom } from "@/components/flashcards/occlusion/use-occlusion-zoom";
import { Switch } from "@/components/ui/switch";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ImageOcclusion } from "@/features/flashcards/image-occlusion";
import { getChordKey } from "@/lib/shortcuts/chord-key";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";
import {
  closestFromTarget,
  isEditableTarget,
} from "@/lib/shortcuts/event-target";

const ARROWS: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowRight: { x: 1, y: 0 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
};
const NUDGE = 0.01;
const MIN_BOX: Point = { x: 0.01, y: 0.01 };
/** Where "Cover an area" puts a box, for those who don't drag one. */
const NEW_BOX = { x: 0.35, y: 0.42, width: 0.3, height: 0.12 };

/**
 * Changes the picture as it is now, not as it was rendered: an upload can end
 * after the areas were edited.
 */
type OcclusionUpdate = (
  current: ImageOcclusion | null,
) => ImageOcclusion | null;

interface OcclusionFieldProps {
  id: string;
  value: ImageOcclusion | null;
  invalid: boolean;
  /** The highest number an area of this card ever had. */
  lastPart: number;
  onChange: (update: OcclusionUpdate) => void;
  onCtrlEnter?: () => void;
  onUploadPendingChange: (pending: boolean) => void;
}

/**
 * The picture of an image occlusion card and the areas it hides: upload,
 * draw, move, resize. Keyboard users add an area and move it with the arrows.
 *
 * @example <OcclusionField id="card-picture" value={picture} invalid={false} lastPart={0} onChange={setPicture} onUploadPendingChange={setPending} />
 */
export function OcclusionField({
  id,
  value,
  invalid,
  lastPart,
  onChange,
  onCtrlEnter,
  onUploadPendingChange,
}: Readonly<OcclusionFieldProps>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { pending, upload } = useOcclusionUpload(
    // A replaced picture keeps its areas, such as a sharper copy of a diagram.
    (image) =>
      onChange((current) =>
        current ? { ...current, image } : { image, hideAll: true, areas: [] },
      ),
    onUploadPendingChange,
  );
  const browse = () => inputRef.current?.click();

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Choose picture"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void upload(file);
        }}
      />
      {value ? (
        <OcclusionEditor
          id={id}
          value={value}
          lastPart={lastPart}
          replacing={pending}
          onChange={onChange}
          onCtrlEnter={onCtrlEnter}
          onReplace={browse}
        />
      ) : (
        <div className="p-4">
          <OcclusionDropzone
            pending={pending}
            invalid={invalid}
            onBrowse={browse}
            onSelectFile={(file) => void upload(file)}
          />
        </div>
      )}
    </>
  );
}

function OcclusionEditor({
  id,
  value,
  lastPart,
  replacing,
  onChange,
  onCtrlEnter,
  onReplace,
}: Readonly<
  Pick<OcclusionFieldProps, "id" | "lastPart" | "onChange" | "onCtrlEnter"> & {
    value: ImageOcclusion;
    replacing: boolean;
    onReplace: () => void;
  }
>) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { pinchHandlers, ...zoom } = useOcclusionZoom(scrollerRef, canvasRef);
  const [state, setState] = useState(() =>
    createOcclusionState(value.areas, lastPart),
  );
  const stateRef = useRef(state);
  const { areas, selected } = state;
  const { image } = value;

  // The form checks and saves the whole card, too much for each step of a drag.
  function preview(action: OcclusionAction) {
    const next = occlusionReducer(stateRef.current, action);
    stateRef.current = next;
    setState(next);
  }

  function dispatch(action: OcclusionAction) {
    const previous = stateRef.current;
    const next = occlusionReducer(previous, action);
    stateRef.current = next;
    setState(next);
    if (next.areas !== previous.areas)
      onChange((current) => current && { ...current, areas: next.areas });
  }

  useEscapeLayer({
    enabled: selected.length > 0,
    tier: "selection",
    onEscape: () => dispatch({ type: "select", parts: [] }),
  });

  function regroup() {
    dispatch({ type: "regroup" });
    canvasRef.current?.focus({ preventScroll: true });
  }

  function addArea() {
    // Each new one a little lower, so it never hides the one before it.
    const step = (areas.length % 5) * 0.08;
    dispatch({ type: "add", box: { ...NEW_BOX, y: NEW_BOX.y + step } });
    canvasRef.current?.focus({ preventScroll: true });
  }

  /** The areas a key acts on: the focused one, unless it is in a selection. */
  function targetParts(event: KeyboardEvent): number[] {
    const focused = closestFromTarget(event.target, "[data-part]");
    const part =
      focused instanceof HTMLElement ? Number(focused.dataset.part) : null;
    return part === null || selected.includes(part) ? selected : [part];
  }

  function nudge(event: KeyboardEvent, parts: number[], arrow: Point) {
    const by = { x: arrow.x * NUDGE, y: arrow.y * NUDGE };
    const boxes = boxesOf(areas, parts);
    dispatch({
      type: "reshape",
      gesture: `nudge-${parts.join("-")}`,
      boxes: reshapeBoxes(
        boxes,
        event.shiftKey
          ? (box) => resizeBox(box, "se", by, MIN_BOX)
          : moveTogether(boxes, by),
      ),
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && selected.length > 0) {
      // Even if prevented: that is how a dialog around it leaves the key to us.
      dispatch({ type: "select", parts: [] });
      event.preventDefault();
      return;
    }
    if (event.defaultPrevented || isEditableTarget(event.target)) return;
    const parts = targetParts(event);
    const arrow = ARROWS[event.key];
    if (event.ctrlKey || event.metaKey) {
      const key = getChordKey(event.key, event.code);
      if (key === "a")
        dispatch({ type: "select", parts: areas.map(({ part }) => part) });
      else if (key === "g") regroup();
      else if (key === "d") dispatch({ type: "duplicate" });
      else if (key === "z")
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
      else if (event.key === "Enter" && onCtrlEnter) onCtrlEnter();
      else return;
    } else if (event.altKey) return;
    else if (parts.length === 0) return;
    else if (event.key === "Delete" || event.key === "Backspace") {
      dispatch({ type: "remove", parts });
      canvasRef.current?.focus({ preventScroll: true });
    } else if (arrow && canvasRef.current?.contains(event.target as Node))
      nudge(event, parts, arrow);
    else return;
    event.preventDefault();
  }

  const ratio = image.width / image.height;
  // The whole picture fits the stage at zoom 1, with room for the grips.
  const fit = `min(100cqw - 2rem, (100cqh - 2rem) * ${ratio})`;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: catches the keys of the canvas and its toolbars, which are operable themselves.
    <div
      onKeyDown={handleKeyDown}
      // Lets Esc drop the selection before it closes a dialog around it.
      data-handles-escape={selected.length > 0 ? "" : undefined}
      className="flex min-w-0 flex-col"
    >
      <TooltipProvider>
        <OcclusionToolbar
          state={state}
          dispatch={dispatch}
          zoom={zoom}
          onAdd={addArea}
          replacing={replacing}
          onReplace={onReplace}
        />
        <div
          ref={stageRef}
          style={{ aspectRatio: ratio }}
          className="group/stage relative max-h-[max(16rem,100svh-22rem)] min-h-48 w-full overflow-hidden bg-muted/40 [container-type:size]"
        >
          <div
            ref={scrollerRef}
            {...pinchHandlers}
            className="size-full touch-none overflow-auto overscroll-contain"
          >
            <div className="grid min-h-full w-max min-w-full place-items-center p-4">
              <OcclusionCanvas
                canvasRef={canvasRef}
                image={image}
                width={`calc(${fit} * ${zoom.zoom})`}
                state={state}
                dispatch={dispatch}
                preview={preview}
              />
            </div>
          </div>
          {selected.length > 0 ? (
            <SelectionToolbar
              stageRef={stageRef}
              zoom={zoom.zoom}
              state={state}
              dispatch={dispatch}
              onRegroup={regroup}
            />
          ) : null}
        </div>
      </TooltipProvider>
      {/* Always there, so the picture never moves while someone draws. */}
      <div className="flex min-h-11 items-center gap-2 border-t px-4 py-2 text-sm">
        {areas.length > 1 ? (
          <>
            <Switch
              id={`${id}-hide-all`}
              checked={value.hideAll}
              onCheckedChange={(hideAll) =>
                onChange((current) => current && { ...current, hideAll })
              }
            />
            <label htmlFor={`${id}-hide-all`}>
              Keep the others covered in review
            </label>
          </>
        ) : (
          <p className="text-muted-foreground">Drag over a label to cover it</p>
        )}
      </div>
    </div>
  );
}
