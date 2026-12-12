import { Folder, Layers, Layers3, type LucideIcon, Shield } from "lucide-react";

/**
 * String identifiers for breadcrumb icons so Server Components can pass them
 * across the Client Component boundary without serializing Lucide functions.
 */
export type BreadcrumbIcon = "folder" | "layers" | "layers-3" | "shield";

export const breadcrumbIconMap: Record<BreadcrumbIcon, LucideIcon> = {
  folder: Folder,
  layers: Layers,
  "layers-3": Layers3,
  shield: Shield,
};
