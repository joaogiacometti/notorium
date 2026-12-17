import type { ScratchpadTool } from "@/components/flashcards/review/use-review-scratchpad";
import { getChordKey } from "@/lib/shortcuts/chord-key";

export type ScratchpadKeyAction =
  | { type: "tool"; tool: ScratchpadTool }
  | { type: "undo" | "redo" | "clear" | "deleteSelection" | "deselect" };

// Tools take single letters like drawing apps (Excalidraw's V, P, E), matched
// by the typed key so every layout follows its labels. They exist only while
// the scratchpad is open.
const toolKeys: Record<string, ScratchpadTool> = {
  v: "select",
  p: "pen",
  e: "eraser",
};

/**
 * The scratchpad action a key press asks for. Delete and Esc act only on a
 * selection, so without one they keep their usual meaning (Esc exits review).
 *
 * @example getScratchpadKeyAction(event, true); // { type: "deleteSelection" }
 */
export function getScratchpadKeyAction(
  event: Pick<
    KeyboardEvent,
    "key" | "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"
  >,
  hasSelection: boolean,
): ScratchpadKeyAction | null {
  const ctrlOrMeta = event.ctrlKey || event.metaKey;
  const chordKey = getChordKey(event.key, event.code);
  if (ctrlOrMeta && !event.altKey && chordKey === "z") {
    return { type: event.shiftKey ? "redo" : "undo" };
  }
  if (event.altKey && !ctrlOrMeta && !event.shiftKey) {
    return chordKey === "c" ? { type: "clear" } : null;
  }
  if (ctrlOrMeta || event.altKey) return null;

  if (hasSelection && (event.key === "Delete" || event.key === "Backspace")) {
    return { type: "deleteSelection" };
  }
  if (hasSelection && event.key === "Escape") return { type: "deselect" };
  const tool = toolKeys[event.key.toLowerCase()];
  return tool ? { type: "tool", tool } : null;
}
