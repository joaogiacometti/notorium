"use client";

import { useEffect, useState } from "react";
import {
  type BreadcrumbIcon,
  breadcrumbIconMap,
} from "@/components/shared/breadcrumb-icons";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Matches Tailwind's `sm` breakpoint (`PHONE_QUERY` in reader).
const BELOW_SM_QUERY = "(max-width: 39.99rem)";

interface PageTopBarTitleProps {
  label: string;
  icon?: BreadcrumbIcon;
  /** Shown inside the popover when the title is truncated or the parent crumb is hidden. */
  parentLabel?: string;
  parentIcon?: BreadcrumbIcon;
  /** When the parent crumb is hidden inline, tapping reveals it alongside the full title. */
  parentHidden?: "mobile" | "always";
  /** Marks the heading as the current breadcrumb node. */
  isBreadcrumbCurrent?: boolean;
  className?: string;
}

/**
 * Renders the page's single-line top-bar `<h1>`. When the title truncates or
 * its parent crumb is hidden inline, tapping or clicking it opens a popover
 * showing the parent context and full unwrapped title.
 *
 * @example
 * <PageTopBarTitle label="On the Origin of Species" parentLabel="classics" parentIcon="folder" parentHidden="mobile" isBreadcrumbCurrent />
 */
export function PageTopBarTitle({
  label,
  icon,
  parentLabel,
  parentIcon,
  parentHidden,
  isBreadcrumbCurrent = false,
  className,
}: Readonly<PageTopBarTitleProps>) {
  // Callback ref state re-binds ResizeObserver whenever swapping between plain
  // text and the popover trigger remounts the <span>.
  const [textEl, setTextEl] = useState<HTMLSpanElement | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [belowSm, setBelowSm] = useState(false);

  useEffect(() => {
    if (!textEl || !label) return;
    const measure = () => {
      setTruncated(textEl.scrollWidth > textEl.clientWidth + 1);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(textEl);
    return () => observer.disconnect();
  }, [textEl, label]);

  useEffect(() => {
    if (parentHidden !== "mobile" || typeof window.matchMedia !== "function") {
      setBelowSm(false);
      return;
    }
    const query = window.matchMedia(BELOW_SM_QUERY);
    const sync = () => setBelowSm(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [parentHidden]);

  const Icon = icon ? breadcrumbIconMap[icon] : null;
  const ParentIcon = parentIcon ? breadcrumbIconMap[parentIcon] : null;
  const parentIsHidden =
    parentHidden === "always" || (parentHidden === "mobile" && belowSm);
  const interactive = truncated || parentIsHidden;

  const labelContent = (
    <>
      {Icon ? (
        <Icon aria-hidden className="size-4.5 shrink-0 text-primary" />
      ) : null}
      <span ref={setTextEl} className="truncate">
        {label}
      </span>
    </>
  );

  if (!interactive) {
    return (
      <h1
        aria-current={isBreadcrumbCurrent ? "page" : undefined}
        title={label}
        className={cn(
          "flex min-w-0 items-center gap-1.5 text-base font-bold tracking-tight text-foreground",
          className,
        )}
      >
        {labelContent}
      </h1>
    );
  }

  return (
    <Popover>
      <h1
        aria-current={isBreadcrumbCurrent ? "page" : undefined}
        className={cn(
          "flex min-w-0 items-center text-base font-bold tracking-tight text-foreground",
          className,
        )}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            title={label}
            className="flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-left outline-none transition-colors hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {labelContent}
          </button>
        </PopoverTrigger>
      </h1>
      <PopoverPortal>
        <PopoverContent
          align="start"
          sideOffset={8}
          className="w-auto max-w-[min(22rem,calc(100vw-2rem))] space-y-1 p-3"
        >
          {parentLabel ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {ParentIcon ? (
                <ParentIcon aria-hidden className="size-4 shrink-0" />
              ) : null}
              <span className="wrap-break-word">{parentLabel}</span>
            </p>
          ) : null}
          <p className="text-sm font-medium text-foreground wrap-break-word">
            {label}
          </p>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
