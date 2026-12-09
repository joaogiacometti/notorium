"use client";

import { Home, Layers, Repeat, Search } from "lucide-react";
import {
  SidebarNavLink,
  sidebarRowClassName,
} from "@/components/navbar/sidebar-nav-row";
import { getFlashcardReviewSessionHref } from "@/lib/navigation/detail-page-back-link";

/**
 * The global section links, shared by the full sidebar and the collapsed rail.
 * Review starts a session over every folder; folder badges scope one.
 */
export const sidebarSections = [
  // Home matches `/` exactly so it doesn't stay active on every nested route.
  { href: "/", label: "Home", icon: Home, exact: true, review: false },
  {
    href: getFlashcardReviewSessionHref(),
    label: "Review",
    icon: Repeat,
    exact: true,
    review: true,
  },
  {
    href: "/flashcards",
    label: "Flashcards",
    icon: Layers,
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
