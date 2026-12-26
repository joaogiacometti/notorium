"use client";

import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  CornersOutIcon,
  CursorIcon,
  FlowArrowIcon,
  HandIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  PaletteIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import {
  type FitViewOptions,
  NodeToolbar,
  Panel,
  Position,
  useReactFlow,
} from "@xyflow/react";
import type { ReactNode } from "react";
import { CONCEPT_TINTS } from "@/components/concept-maps/concept-map-colors";
import type {
  ConceptMapAction,
  ConceptMapState,
} from "@/components/concept-maps/concept-map-state";
import type { MapTool } from "@/components/concept-maps/use-concept-map-shortcuts";
import {
  PHONE_QUERY,
  useMediaQuery,
} from "@/components/reader/use-media-query";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { NotoMark } from "@/components/shared/noto";
import {
  ToolbarButton,
  ToolbarDivider,
} from "@/components/shared/toolbar-button";
import { moveToolbarFocus } from "@/components/shared/toolbar-focus";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CONCEPT_COLORS } from "@/features/concept-maps/contract";
import { REDUCED_MOTION_QUERY } from "@/lib/ui/view-motion";
import { cn } from "@/lib/utils";

/**
 * The view of the map that opening it and "Show the whole map" give, with
 * room for a concept's toolbar above it and the dock below.
 */
export const FIT_VIEW: FitViewOptions = {
  padding: { x: "24px", top: "88px", bottom: "88px" },
  maxZoom: 1,
};

const NO_COLOR = "none";

/** How the view travels when a button moves it: at once with reduced motion. */
export function viewGlide(): { duration: number } {
  return {
    duration: window.matchMedia(REDUCED_MOTION_QUERY).matches ? 0 : 200,
  };
}

function Toolbar({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      onKeyDown={moveToolbarFocus}
      className="flex items-center gap-0.5 rounded-lg border bg-card p-1 shadow-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-150"
    >
      {children}
    </div>
  );
}

interface MapControlsProps {
  state: ConceptMapState;
  dispatch: (action: ConceptMapAction) => void;
}

/** What an empty map says, and the way to start it. */
export function EmptyMapPrompt({ onAdd }: Readonly<{ onAdd: () => void }>) {
  return (
    <Panel
      position="top-center"
      className="top-1/4! w-80 max-w-[calc(100%-2rem)]"
    >
      {/* React Flow centers the panel with a transform, so what moves is in it. */}
      <div className="flex flex-col items-center text-center motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-200">
        <div className="noto-cheer">
          <NotoMark className="size-14" />
        </div>
        <h2 className="mt-3 text-xl font-bold tracking-tight">
          Map what you know
        </h2>
        <p className="mt-1 mb-4 text-pretty text-sm text-muted-foreground">
          Add the main ideas, then link them and say how they connect. Try it
          from memory first, then check your notes.
        </p>
        <Button type="button" onClick={onAdd}>
          <PlusIcon aria-hidden weight="bold" className="size-4" /> Add concept
        </Button>
      </div>
    </Panel>
  );
}

/** The bar for the whole map: tools, add, undo and zoom. */
export function MapDock({
  state,
  dispatch,
  tool,
  onToolChange,
  onAdd,
}: Readonly<
  MapControlsProps & {
    tool: MapTool;
    onToolChange: (tool: MapTool) => void;
    onAdd: () => void;
  }
>) {
  const flow = useReactFlow();
  return (
    <Toolbar label="Map">
      <ToolbarButton
        label="Select"
        icon={CursorIcon}
        shortcutId="concept-map-select"
        pressed={tool === "select"}
        onClick={() => onToolChange("select")}
      />
      <ToolbarButton
        label="Move the canvas"
        icon={HandIcon}
        shortcutId="concept-map-hand"
        pressed={tool === "hand"}
        onClick={() => onToolChange("hand")}
      />
      <ToolbarButton label="Add concept" icon={PlusIcon} bold onClick={onAdd} />
      <ToolbarDivider />
      <ToolbarButton
        label="Undo"
        icon={ArrowUUpLeftIcon}
        shortcutId="concept-map-undo"
        disabled={state.past.length === 0}
        onClick={() => dispatch({ type: "undo" })}
      />
      <ToolbarButton
        label="Redo"
        icon={ArrowUUpRightIcon}
        shortcutId="concept-map-redo"
        disabled={state.future.length === 0}
        onClick={() => dispatch({ type: "redo" })}
      />
      <ToolbarDivider />
      <ToolbarButton
        label="Zoom out"
        icon={MagnifyingGlassMinusIcon}
        className="max-sm:hidden"
        onClick={() => void flow.zoomOut(viewGlide())}
      />
      <ToolbarButton
        label="Zoom in"
        icon={MagnifyingGlassPlusIcon}
        className="max-sm:hidden"
        onClick={() => void flow.zoomIn(viewGlide())}
      />
      <ToolbarButton
        label="Show the whole map"
        icon={CornersOutIcon}
        onClick={() => void flow.fitView({ ...FIT_VIEW, ...viewGlide() })}
      />
    </Toolbar>
  );
}

/** Says what a new link waits for, and how to give up on it. */
export function LinkingPrompt({
  dispatch,
}: Readonly<Pick<MapControlsProps, "dispatch">>) {
  return (
    <Toolbar label="New link">
      <p role="status" className="px-2 text-sm">
        Choose the concept to link to
      </p>
      <Button
        type="button"
        variant="ghost"
        onClick={() => dispatch({ type: "stop-linking" })}
      >
        Cancel
      </Button>
    </Toolbar>
  );
}

/**
 * What can be done with the selection, right above it. Phones have no room
 * beside a concept, so there it sits above the dock.
 */
export function SelectionToolbar({
  state,
  dispatch,
}: Readonly<MapControlsProps>) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { selectedIds, content } = state;
  const selected = content.concepts.filter(({ id }) =>
    selectedIds.includes(id),
  );
  const conceptIds = selected.map(({ id }) => id);
  const onlyId = selectedIds.length === 1 ? selectedIds[0] : null;
  const isOneConcept = onlyId !== null && conceptIds.length === 1;

  const toolbar = (
    <Toolbar label="Selection">
      {onlyId ? (
        <ToolbarButton
          label={isOneConcept ? "Edit concept" : "Edit link"}
          icon={CONCEPT_ICONS.edit}
          shortcutId="concept-map-edit"
          onClick={() => dispatch({ type: "edit", id: onlyId })}
        />
      ) : null}
      {isOneConcept ? (
        <ToolbarButton
          label="Link to another concept"
          icon={FlowArrowIcon}
          disabled={content.concepts.length < 2}
          onClick={() => dispatch({ type: "start-linking", from: onlyId })}
        />
      ) : null}
      {conceptIds.length > 0 ? (
        <ColorMenu
          value={selected[0].color ?? NO_COLOR}
          onChange={(value) =>
            dispatch({
              type: "color",
              ids: conceptIds,
              color: CONCEPT_COLORS.find((color) => color === value),
            })
          }
        />
      ) : null}
      <ToolbarButton
        label="Delete"
        icon={TrashIcon}
        shortcutId="concept-map-delete"
        onClick={() => dispatch({ type: "remove", ids: selectedIds })}
      />
    </Toolbar>
  );
  return !isPhone && conceptIds.length > 0 ? (
    <NodeToolbar
      nodeId={conceptIds}
      isVisible
      position={Position.Top}
      offset={32}
    >
      {toolbar}
    </NodeToolbar>
  ) : (
    toolbar
  );
}

function ColorMenu({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (value: string) => void }>) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Color"
            >
              <PaletteIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Color</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="center">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          <ColorItem
            value={NO_COLOR}
            label="No color"
            tint="[--tint:var(--card)]"
          />
          {CONCEPT_COLORS.map((color) => (
            <ColorItem key={color} value={color} {...CONCEPT_TINTS[color]} />
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ColorItem({
  value,
  label,
  tint,
}: Readonly<{ value: string; label: string; tint: string }>) {
  return (
    <DropdownMenuRadioItem value={value}>
      <span
        aria-hidden
        className={cn(
          "size-4 rounded-full border border-foreground/20 bg-(--tint)",
          tint,
        )}
      />
      {label}
    </DropdownMenuRadioItem>
  );
}
