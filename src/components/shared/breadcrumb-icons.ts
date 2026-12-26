import { FolderIcon, HouseIcon, ShieldIcon } from "@phosphor-icons/react/ssr";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { IconComponent } from "@/components/shared/icon-component";

/**
 * String identifiers for breadcrumb icons so Server Components can pass them
 * across the Client Component boundary without serializing icon functions.
 */
export type BreadcrumbIcon = "home" | "folder" | "flashcards" | "shield";

export const breadcrumbIconMap: Record<BreadcrumbIcon, IconComponent> = {
  home: HouseIcon,
  folder: FolderIcon,
  flashcards: CONCEPT_ICONS.flashcards,
  shield: ShieldIcon,
};
