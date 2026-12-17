"use client";

import { House, Search } from "lucide-react";
import {
  SidebarNavLink,
  sidebarRowClassName,
} from "@/components/navbar/sidebar-nav-row";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Kbd } from "@/components/ui/kbd";
import { getReviewSessionHref } from "@/lib/navigation/detail-page-back-link";
import { resolvePlatformShortcutKeys } from "@/lib/shortcuts/format";
import { getShortcutById } from "@/lib/shortcuts/registry";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

/**
 * The global section links, shared by the full sidebar and the collapsed rail.
 * Review starts a session over every folder; folder badges scope one.
 */
export const sidebarSections = [
  { href: "/home", label: "Home", icon: House, exact: true, review: false },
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
  const isMac = useIsMac();
  const shortcut = getShortcutById("global-search");
  const searchKeys = shortcut
    ? resolvePlatformShortcutKeys(shortcut, isMac)
    : [];
  return (
    <nav aria-label="Sections" className="space-y-0.5 px-1 pt-3">
      <button
        type="button"
        onClick={onOpenSearch}
        className={cn(
          sidebarRowClassName(false),
          "mb-3 border bg-card hover:border-primary/40 hover:bg-card",
        )}
      >
        <Search className="size-4 shrink-0" />
        Search
        {/* Phones have no keyboard to press it with. */}
        <span className="ml-auto hidden gap-0.5 sm:flex">
          {searchKeys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </span>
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
