"use client";

import { Search, X } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SearchInputProps extends ComponentProps<typeof Input> {
  /** Shows a clear button while the field has text. */
  onClear?: () => void;
}

/**
 * Search field for lists, settings, and dialogs: an `Input` led by a search
 * icon, with an optional clear button.
 *
 * @example
 * <SearchInput value={query} onChange={...} placeholder="Search name or email…" />
 */
export function SearchInput({
  className,
  onClear,
  value,
  ...props
}: Readonly<SearchInputProps>) {
  const showClear = Boolean(onClear) && String(value ?? "").length > 0;

  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        className={cn("pl-9", showClear && "pr-9")}
        {...props}
      />
      {showClear ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClear}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
        >
          <X />
        </Button>
      ) : null}
    </div>
  );
}
