"use client";

import { useEffect, useEffectEvent } from "react";
import { isEditableTarget } from "@/lib/shortcuts/event-target";
import { isOverlayActive } from "@/lib/shortcuts/overlays";

/**
 * Escape dismissal tiers from innermost to outermost. Within the same tier,
 * active layers unwind in strict LIFO order (most recently activated first).
 *
 * Radix overlays (dialogs, alert dialogs, popovers, menus, sheets, selects)
 * and local widget menus (composer slash commands, note-link picker, focused
 * assistant sidebar) run ahead of this stack and consume Escape first.
 */
export type EscapeLayerTier = "selection" | "mode" | "view";

const TIER_PRIORITY: Record<EscapeLayerTier, number> = {
  selection: 3,
  mode: 2,
  view: 1,
};

export interface UseEscapeLayerOptions {
  /** Whether this layer is active and eligible to handle Escape. */
  enabled: boolean;
  /** Semantic layer depth: selection peels before mode, mode before view. */
  tier: EscapeLayerTier;
  /** Skip Escape presses originating from an input, textarea, or editor. */
  ignoreEditable?: boolean;
  /** Called when this layer is the top eligible layer for an unhandled Escape. */
  onEscape: () => void;
}

interface RegisteredEscapeLayer {
  tier: EscapeLayerTier;
  order: number;
  ignoreEditable: boolean;
  onEscape: () => void;
}

const layers: RegisteredEscapeLayer[] = [];
let nextOrder = 0;

/**
 * Whether a keydown event is an unmodified, non-repeating, unhandled Escape press.
 *
 * @example if (!isPlainEscapeKey(event)) return;
 */
export function isPlainEscapeKey(
  event: Pick<
    KeyboardEvent,
    "key" | "defaultPrevented" | "repeat" | "altKey" | "ctrlKey" | "metaKey"
  >,
): boolean {
  return (
    event.key === "Escape" &&
    !event.defaultPrevented &&
    !event.repeat &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey
  );
}

function handleDocumentEscape(event: KeyboardEvent): void {
  if (!isPlainEscapeKey(event) || isOverlayActive(event.target)) return;

  const editable = isEditableTarget(event.target);
  let top: RegisteredEscapeLayer | null = null;

  for (const layer of layers) {
    if (layer.ignoreEditable && editable) continue;
    if (
      !top ||
      TIER_PRIORITY[layer.tier] > TIER_PRIORITY[top.tier] ||
      (layer.tier === top.tier && layer.order > top.order)
    ) {
      top = layer;
    }
  }

  if (!top) return;
  event.preventDefault();
  top.onEscape();
}

/**
 * Registers an Escape handler in the app's LIFO dismissal stack so nested
 * selections, modes, and full-page views peel one layer per Esc press.
 *
 * @example
 * useEscapeLayer({ enabled: isOpen, tier: "mode", onEscape: close });
 */
export function useEscapeLayer({
  enabled,
  tier,
  ignoreEditable = false,
  onEscape,
}: UseEscapeLayerOptions): void {
  const handleEscape = useEffectEvent(onEscape);

  useEffect(() => {
    if (!enabled) return;

    const entry: RegisteredEscapeLayer = {
      tier,
      order: ++nextOrder,
      ignoreEditable,
      onEscape: () => handleEscape(),
    };
    layers.push(entry);
    if (layers.length === 1) {
      document.addEventListener("keydown", handleDocumentEscape);
    }

    return () => {
      const index = layers.indexOf(entry);
      if (index !== -1) layers.splice(index, 1);
      if (layers.length === 0) {
        document.removeEventListener("keydown", handleDocumentEscape);
      }
    };
  }, [enabled, tier, ignoreEditable]);
}
