"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconComponent } from "@/components/shared/icon-component";
import { cn } from "@/lib/utils";

/**
 * The idle, hover, and current colors of a navigation item, shared by the
 * sidebar, its collapsed rail, and the settings sections.
 */
export function sidebarRowTone(active: boolean): string {
  return active
    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground";
}

/**
 * Shared row styling for the left menu so links and the search button stay
 * visually consistent (Review, Flashcards, Search).
 */
export function sidebarRowClassName(active: boolean): string {
  return cn(
    "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    sidebarRowTone(active),
  );
}

export function isSectionActive(
  pathname: string,
  href: string,
  exact: boolean,
) {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`));
}

interface SidebarNavLinkProps {
  href: string;
  label: string;
  icon: IconComponent;
  /** Match the path exactly instead of treating descendants as active. */
  exact?: boolean;
  /** Due cards behind this link; hidden at 0. */
  dueCount?: number;
}

/**
 * Active-aware navigation link for the left menu.
 *
 * @example
 * <SidebarNavLink href="/flashcards" label="Flashcards" icon={CONCEPT_ICONS.flashcards} />
 */
export function SidebarNavLink({
  href,
  label,
  icon: Icon,
  exact = false,
  dueCount = 0,
}: Readonly<SidebarNavLinkProps>) {
  const pathname = usePathname();
  const active = isSectionActive(pathname, href, exact);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={sidebarRowClassName(active)}
    >
      <Icon aria-hidden className="size-4.5 shrink-0" />
      {label}
      {dueCount > 0 ? (
        <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground">
          {dueCount}
          <span className="sr-only"> due</span>
        </span>
      ) : null}
    </Link>
  );
}
