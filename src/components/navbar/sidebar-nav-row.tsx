"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Shared row styling for the left menu so links and the search button stay
 * visually consistent (Review, Flashcards, Search).
 */
export function sidebarRowClassName(active: boolean): string {
  return cn(
    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
    active
      ? "bg-muted text-foreground"
      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
  );
}

interface SidebarNavLinkProps {
  href: string;
  label: string;
  icon: LucideIcon;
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
  const active = exact
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={sidebarRowClassName(active)}
    >
      <Icon className="size-4 shrink-0" />
      {label}
      {dueCount > 0 ? (
        <span className="ml-auto rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">
          {dueCount}
          <span className="sr-only"> due</span>
        </span>
      ) : null}
    </Link>
  );
}
