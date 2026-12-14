import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import {
  type BreadcrumbIcon,
  breadcrumbIconMap,
} from "@/components/shared/breadcrumb-icons";
import { MobileMenuButton } from "@/components/shared/mobile-sidebar-sheet";
import { PageTopBarTitle } from "@/components/shared/page-top-bar-title";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type { BreadcrumbIcon };

export interface BreadcrumbItem {
  label: string;
  /** When set, the crumb links here. */
  href?: string;
  icon?: BreadcrumbIcon;
}

/**
 * Where the page sits: an optional parent (a folder, or a section that links
 * back) and an optional current page, which renders as the page's visible
 * `<h1>` and is never linked. Omit `current` when the canvas owns an editable
 * title so the title is never stated twice.
 */
export interface Breadcrumb {
  parent?: BreadcrumbItem;
  current?: Omit<BreadcrumbItem, "href">;
}

interface PageTopBarProps {
  /** Omitted when nothing is open, so the bar shows no location. */
  breadcrumb?: Breadcrumb;
  /** Page-level actions rendered before the assistant launcher. */
  actions?: ReactNode;
}

/**
 * Sticky header bar at the top of a page's content area, and the only bar
 * above it: phones get the menu button here rather than in a bar of its own.
 * It shows the location breadcrumb (with `current` as the page's `<h1>`),
 * page-level actions, and the assistant launcher pinned on the right. The
 * 3.5rem height matches the layout's `calc(100dvh-3.5rem)` assumptions.
 *
 * @example
 * <PageTopBar
 *   breadcrumb={{
 *     parent: { label: "Flashcards", href: "/flashcards", icon: "flashcards" },
 *     current: { label: "Biology › Cells" },
 *   }}
 *   actions={<ActionsMenu />}
 * />
 */
export function PageTopBar({ breadcrumb, actions }: Readonly<PageTopBarProps>) {
  const hasBreadcrumb = Boolean(breadcrumb?.parent || breadcrumb?.current);
  // On phones, non-link parent folders hide so the current title gets the
  // space; tapping the title reveals the folder and full unwrapped name.
  const hideParentOnMobile = Boolean(
    breadcrumb?.parent && !breadcrumb.parent.href && breadcrumb.current,
  );
  // Linked parents (e.g. Flashcards back link) collapse to their icon on phones.
  const compactParentOnMobile = Boolean(
    breadcrumb?.parent?.href && breadcrumb.parent.icon && breadcrumb.current,
  );

  return (
    <div className="sticky top-0 z-chrome flex h-14 shrink-0 items-center gap-1 border-b bg-background/80 px-3 backdrop-blur sm:gap-2 sm:px-6">
      <MobileMenuButton />
      {hasBreadcrumb && breadcrumb ? (
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1 text-sm sm:pl-1"
        >
          {breadcrumb.parent ? (
            <ParentCrumb
              item={breadcrumb.parent}
              constrainWidth={Boolean(breadcrumb.current)}
              hideOnMobile={hideParentOnMobile}
              compactOnMobile={compactParentOnMobile}
            />
          ) : null}
          {breadcrumb.parent && breadcrumb.current ? (
            <ChevronRight
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground/50",
                hideParentOnMobile && "hidden sm:block",
              )}
            />
          ) : null}
          {breadcrumb.current ? (
            <PageTopBarTitle
              label={breadcrumb.current.label}
              icon={breadcrumb.current.icon}
              parentLabel={breadcrumb.parent?.label}
              parentIcon={breadcrumb.parent?.icon}
              parentHidden={hideParentOnMobile ? "mobile" : undefined}
              isBreadcrumbCurrent
            />
          ) : null}
        </nav>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions}
        <AssistantLauncherButton />
      </div>
    </div>
  );
}

interface PageTopBarSkeletonProps {
  /** Number of icon-action placeholders before the assistant launcher slot. */
  actionCount?: number;
}

const ACTION_SKELETON_KEYS = ["a", "b", "c", "d"] as const;

/**
 * Loading placeholder that mirrors {@link PageTopBar}'s height and border so
 * `loading.tsx` skeletons keep the same top bar and avoid layout shift.
 */
export function PageTopBarSkeleton({
  actionCount = 0,
}: Readonly<PageTopBarSkeletonProps> = {}) {
  const slots = ACTION_SKELETON_KEYS.slice(0, actionCount);
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 border-b px-3 sm:gap-2 sm:px-6">
      <MobileMenuButton />
      <Skeleton className="h-4 w-40" />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {slots.map((key) => (
          <Skeleton key={key} className="size-9 rounded-md" />
        ))}
        <Skeleton className="size-9 rounded-md" />
      </div>
    </div>
  );
}

interface ParentCrumbProps {
  item: BreadcrumbItem;
  constrainWidth: boolean;
  hideOnMobile: boolean;
  compactOnMobile: boolean;
}

function ParentCrumb({
  item,
  constrainWidth,
  hideOnMobile,
  compactOnMobile,
}: Readonly<ParentCrumbProps>) {
  const Icon = item.icon ? breadcrumbIconMap[item.icon] : null;
  const content = (
    <>
      {Icon ? <Icon className="size-4 shrink-0" /> : null}
      <span
        className={cn("truncate", compactOnMobile && "sr-only sm:not-sr-only")}
      >
        {item.label}
      </span>
    </>
  );

  const parentClass = cn(
    "min-w-0 items-center gap-1.5 text-muted-foreground",
    hideOnMobile ? "hidden sm:flex" : "flex",
    compactOnMobile && "shrink-0 sm:shrink",
    constrainWidth && "sm:max-w-[45%] md:max-w-none",
    constrainWidth && !hideOnMobile && !compactOnMobile && "max-w-[38%]",
  );

  if (!item.href) {
    return (
      <span title={item.label} className={parentClass}>
        {content}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      title={item.label}
      className={cn(parentClass, "transition-colors hover:text-foreground")}
    >
      {content}
    </Link>
  );
}
