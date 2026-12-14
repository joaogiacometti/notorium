"use client";

import { Search } from "lucide-react";
import {
  SidebarNavLink,
  sidebarRowClassName,
} from "@/components/navbar/sidebar-nav-row";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";

/**
 * The global section links, shared by the full sidebar and the collapsed rail.
 * Review starts a session over every folder; folder badges scope one.
 */
export const sidebarSections = [
  {
    href: getReviewSessionHref(),
    label: "Review",
    icon: CONCEPT_ICONS.review,
    exact: true,
    review: true,
  },
  {
    href: "/flashcards",
    label: "Flashcards",
    icon: CONCEPT_ICONS.flashcards,
    exact: false,
    review: false,
  },
] as const;

interface AppSidebarNavProps {
  onOpenSearch: () => void;
  /** Cards due across every folder, shown on Review. */
  dueFlashcardCount: number;
}

/**
 * Left-menu list: the search trigger and the global section links grouped as
 * one tight list. Folders are the tree rendered below this.
 */
export function AppSidebarNav({
  onOpenSearch,
  dueFlashcardCount,
}: Readonly<AppSidebarNavProps>) {
  return (
    <nav aria-label="Sections" className="space-y-0.5 px-1">
      <button
        type="button"
        onClick={onOpenSearch}
        className={sidebarRowClassName(false)}
      >
        <Search className="size-4 shrink-0" />
        Search
      </button>
      {sidebarSections.map((section) => (
        <SidebarNavLink
          key={section.href}
          href={section.href}
          label={section.label}
          icon={section.icon}
          exact={section.exact}
          dueCount={section.review ? dueFlashcardCount : 0}
        />
      ))}
    </nav>
  );
}
