"use client";

import {
  ArrowsMergeIcon,
  ArrowsSplitIcon,
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  CopyIcon,
  ImageSquareIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { barPosition } from "@/components/flashcards/occlusion/bar-position";
import { boxAround } from "@/components/flashcards/occlusion/occlusion-geometry";
import {
  canAdd,
  canDuplicate,
  canMerge,
  canSplit,
  type OcclusionAction,
  type OcclusionState,
} from "@/components/flashcards/occlusion/occlusion-state";
import {
  Toolbar,
  ToolbarButton,
  ToolbarDivider,
} from "@/components/shared/toolbar-button";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface OcclusionToolbarProps {
  state: OcclusionState;
  dispatch: (action: OcclusionAction) => void;
}

const ZOOM_STEP = 1.4;

/**
 * The bar over the picture: add an area, undo, zoom, and swap the picture.
 *
 * @example <OcclusionToolbar state={state} dispatch={dispatch} zoom={zoom} onAdd={add} replacing={false} onReplace={browse} />
 */
export function OcclusionToolbar({
  state,
  dispatch,
  zoom,
  onAdd,
  replacing,
  onReplace,
}: Readonly<
  OcclusionToolbarProps & {
    zoom: {
      zoom: number;
      canZoomIn: boolean;
      zoomBy: (factor: number) => void;
      resetZoom: () => void;
    };
    onAdd: () => void;
    replacing: boolean;
    onReplace: () => void;
  }
>) {
  return (
    <Toolbar label="Picture" className="flex-wrap border-b px-1 py-1 sm:px-2">
      <ToolbarButton
        label="Cover an area"
        icon={PlusIcon}
        bold
        disabled={!canAdd(state)}
        onClick={onAdd}
      />
      <ToolbarDivider />
      <ToolbarButton
        label="Undo"
        icon={ArrowUUpLeftIcon}
        shortcutId="occlusion-undo"
        disabled={state.past.length === 0}
        onClick={() => dispatch({ type: "undo" })}
      />
      <ToolbarButton
        label="Redo"
        icon={ArrowUUpRightIcon}
        shortcutId="occlusion-redo"
        disabled={state.future.length === 0}
        onClick={() => dispatch({ type: "redo" })}
      />
      <ToolbarDivider />
      <ToolbarButton
        label="Zoom out"
        icon={MagnifyingGlassMinusIcon}
        disabled={zoom.zoom === 1}
        onClick={() => zoom.zoomBy(1 / ZOOM_STEP)}
      />
      <Button
        type="button"
        variant="ghost"
        className="min-w-12 px-0 font-normal tabular-nums sm:min-w-14"
        title="Show the whole picture"
        aria-label={`Zoom ${Math.round(zoom.zoom * 100)}%, show the whole picture`}
        onClick={zoom.resetZoom}
      >
        {Math.round(zoom.zoom * 100)}%
      </Button>
      <ToolbarButton
        label="Zoom in"
        icon={MagnifyingGlassPlusIcon}
        disabled={!zoom.canZoomIn}
        onClick={() => zoom.zoomBy(ZOOM_STEP)}
      />
      <ToolbarDivider />
      <ToolbarButton
        label="Replace picture"
        icon={replacing ? Spinner : ImageSquareIcon}
        disabled={replacing}
        onClick={onReplace}
      />
    </Toolbar>
  );
}

/**
 * What can be done with the selected areas, right by them. It lies over the
 * scroller and not in it, so it stays in view however far the picture is
 * zoomed in, and out of the way while an area is dragged.
 *
 * @example <SelectionToolbar stageRef={stageRef} zoom={zoom} state={state} dispatch={dispatch} onRegroup={regroup} />
 */
export function SelectionToolbar({
  state,
  dispatch,
  onRegroup,
  stageRef,
  zoom,
}: Readonly<
  OcclusionToolbarProps & {
    onRegroup: () => void;
    /** Holds the picture; the bar never leaves it. */
    stageRef: RefObject<HTMLElement | null>;
    zoom: number;
  }
>) {
  const barRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>();
  const { areas, selected } = state;

  function place() {
    if (stageRef.current && barRef.current)
      setPosition(besideSelection(stageRef.current, barRef.current));
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: measures again whenever the areas or the picture's size changed.
  useLayoutEffect(place, [areas, selected, zoom]);

  const placeAgain = useEffectEvent(place);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handleChange = () => placeAgain();
    const observer = new ResizeObserver(handleChange);
    observer.observe(stage);
    // Scrolling does not bubble.
    const options = { capture: true, passive: true };
    stage.addEventListener("scroll", handleChange, options);
    return () => {
      observer.disconnect();
      stage.removeEventListener("scroll", handleChange, options);
    };
  }, [stageRef]);

  const splits = canSplit(state) && !canMerge(state);
  return (
    <div
      ref={barRef}
      className="absolute z-raised group-has-[[data-part]:active]/stage:invisible"
      style={{ ...position, visibility: position ? undefined : "hidden" }}
    >
      <Toolbar
        label="Selected areas"
        className="rounded-lg border bg-card p-0.5 shadow-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
      >
        {splits || selected.length > 1 ? (
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={!splits && !canMerge(state)}
              onClick={onRegroup}
            >
              {splits ? (
                <ArrowsSplitIcon aria-hidden />
              ) : (
                <ArrowsMergeIcon aria-hidden />
              )}
              {splits ? "Ask separately" : "Ask together"}
            </Button>
            <ToolbarDivider />
          </>
        ) : null}
        <ToolbarButton
          label="Duplicate"
          icon={CopyIcon}
          shortcutId="occlusion-duplicate"
          disabled={!canDuplicate(state)}
          onClick={() => dispatch({ type: "duplicate" })}
        />
        <ToolbarButton
          label="Delete"
          icon={TrashIcon}
          shortcutId="occlusion-delete"
          onClick={() => dispatch({ type: "remove", parts: selected })}
        />
      </Toolbar>
    </div>
  );
}

function besideSelection(stage: HTMLElement, bar: HTMLElement) {
  const frame = stage.getBoundingClientRect();
  const measure = (selector: string) =>
    Array.from(stage.querySelectorAll(selector), (area) => {
      const { left, top, width, height } = area.getBoundingClientRect();
      return { x: left - frame.left, y: top - frame.top, width, height };
    });
  return barPosition(
    bar.getBoundingClientRect(),
    frame,
    boxAround(measure('[data-part]:has([aria-pressed="true"])')),
    measure('[data-part]:has([aria-pressed="false"])'),
  );
}
