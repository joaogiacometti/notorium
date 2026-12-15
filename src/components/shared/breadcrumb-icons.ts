import { Folder, House, type LucideIcon, Shield } from "lucide-react";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";

/**
 * String identifiers for breadcrumb icons so Server Components can pass them
 * across the Client Component boundary without serializing Lucide functions.
 */
export type BreadcrumbIcon = "home" | "folder" | "flashcards" | "shield";

export const breadcrumbIconMap: Record<BreadcrumbIcon, LucideIcon> = {
  home: House,
  folder: Folder,
  flashcards: CONCEPT_ICONS.flashcards,
  shield: Shield,
};
