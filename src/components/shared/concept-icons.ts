import {
  Layers,
  LineSquiggle,
  type LucideIcon,
  Pencil,
  Repeat,
  Sparkles,
} from "lucide-react";

/**
 * One icon per app concept, so Flashcards, Review, the assistant, Draw, and
 * Edit/Rename look the same on every surface. Sparkles belongs to the
 * assistant alone; drawing uses a freehand stroke so it stays distinct from
 * editing.
 *
 * @example
 * <CONCEPT_ICONS.review className="size-4" />
 */
export const CONCEPT_ICONS = {
  flashcards: Layers,
  review: Repeat,
  assistant: Sparkles,
  draw: LineSquiggle,
  edit: Pencil,
} as const satisfies Record<string, LucideIcon>;
