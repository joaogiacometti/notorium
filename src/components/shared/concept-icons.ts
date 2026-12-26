import {
  GraduationCapIcon,
  PencilSimpleIcon,
  PenNibIcon,
  SparkleIcon,
  StackIcon,
} from "@phosphor-icons/react/ssr";
import type { IconComponent } from "@/components/shared/icon-component";

/**
 * One icon per app concept, so Flashcards, Review, the assistant, Draw, and
 * Edit/Rename look the same on every surface. The sparkle belongs to the
 * assistant alone; drawing uses a pen nib so it stays distinct from the
 * pencil that edits.
 *
 * @example
 * <CONCEPT_ICONS.review aria-hidden className="size-4.5" />
 */
export const CONCEPT_ICONS = {
  flashcards: StackIcon,
  review: GraduationCapIcon,
  assistant: SparkleIcon,
  draw: PenNibIcon,
  edit: PencilSimpleIcon,
} as const satisfies Record<string, IconComponent>;
