import { Layers, type LucideIcon, Repeat, Sparkles } from "lucide-react";

/**
 * One icon per app concept, so Flashcards, Review, and the assistant look the
 * same on every surface. Sparkles belongs to the assistant alone.
 *
 * @example
 * <CONCEPT_ICONS.review className="size-4" />
 */
export const CONCEPT_ICONS = {
  flashcards: Layers,
  review: Repeat,
  assistant: Sparkles,
} as const satisfies Record<string, LucideIcon>;
