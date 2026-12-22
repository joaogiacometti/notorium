"use client";

import { type RefObject, useEffect, useEffectEvent } from "react";
import type { Side } from "@/components/concept-maps/concept-map-geometry";
import type {
  ConceptMapAction,
  ConceptMapState,
} from "@/components/concept-maps/concept-map-state";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";
import { isEditableTarget } from "@/lib/shortcuts/event-target";
import { isOverlayActive } from "@/lib/shortcuts/overlays";

/** What dragging the empty canvas does: draw a box to select, or move the view. */
export type MapTool = "select" | "hand";

const TOOL_KEYS: Record<string, MapTool> = { v: "select", h: "hand" };

const ARROW_SIDES: Record<string, Side> = {
  ArrowUp: "top",
  ArrowRight: "right",
  ArrowDown: "bottom",
  ArrowLeft: "left",
};

/**
 * The canvas keys React Flow has no part in: V and H to pick a tool, undo and
 * redo, delete, Enter to edit, Alt and an arrow to grow a linked concept, and
 * Esc to leave linking and then the selection.
 *
 * @example useConceptMapShortcuts(canvasRef, state, dispatch, grow, setTool);
 */
export function useConceptMapShortcuts(
  canvas: RefObject<HTMLElement | null>,
  { selectedIds, linkingFromId }: ConceptMapState,
  dispatch: (action: ConceptMapAction) => void,
  grow: (fromId: string, side: Side) => void,
  setTool: (tool: MapTool) => void,
): void {
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    if (
      event.defaultPrevented ||
      isEditableTarget(target) ||
      isOverlayActive(target)
    ) {
      return;
    }
    // Removing a selected item drops focus to the body.
    const isOnMap =
      target === document.body ||
      (target instanceof Element && canvas.current?.contains(target));
    if (!isOnMap) return;

    const focused = target instanceof HTMLElement ? target.dataset : {};
    if (event.altKey) {
      const side = ARROW_SIDES[event.key];
      if (!side || !focused.id || !selectedIds.includes(focused.id)) return;
      event.preventDefault();
      // React Flow would also move the concept.
      event.stopPropagation();
      grow(focused.id, side);
    } else if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      dispatch({ type: event.shiftKey ? "redo" : "undo" });
    } else if (event.key === "Delete" || event.key === "Backspace") {
      // A focused item outside the selection is the one the key is meant for.
      const focusedId = focused.id ?? focused.mapItem;
      const ids =
        focusedId && !selectedIds.includes(focusedId)
          ? [focusedId]
          : selectedIds;
      if (ids.length === 0) return;
      event.preventDefault();
      dispatch({ type: "remove", ids });
    } else if (event.key === "Enter") {
      // The press that selects a concept does not also edit it.
      if (!focused.id || linkingFromId || !selectedIds.includes(focused.id)) {
        return;
      }
      event.preventDefault();
      dispatch({ type: "edit", id: focused.id });
    } else {
      const tool = TOOL_KEYS[event.key.toLowerCase()];
      if (tool) setTool(tool);
    }
  });
  useEffect(() => {
    // Captured before React Flow reacts, while the selection is still the old one.
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  useEscapeLayer({
    enabled: linkingFromId !== null,
    tier: "mode",
    onEscape: () => dispatch({ type: "stop-linking" }),
  });
  useEscapeLayer({
    enabled: selectedIds.length > 0 && linkingFromId === null,
    tier: "selection",
    ignoreEditable: true,
    onEscape: () => dispatch({ type: "select-only", ids: [] }),
  });
}
