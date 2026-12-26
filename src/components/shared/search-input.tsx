"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { type ComponentProps, useRef } from "react";
import { ClearFilterButton } from "@/components/shared/clear-filter-button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SearchInputProps extends Omit<ComponentProps<typeof Input>, "ref"> {
  /** Shows a clear button while the field has text; clearing keeps focus in the field. */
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
  const inputRef = useRef<HTMLInputElement>(null);
  const showClear = Boolean(onClear) && String(value ?? "").length > 0;

  return (
    <div className={cn("relative min-w-0", className)}>
      <MagnifyingGlassIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        value={value}
        className={cn("pl-9", showClear && "pr-9")}
        {...props}
      />
      {showClear ? (
        <ClearFilterButton
          label="Clear search"
          onClear={() => {
            onClear?.();
            // The button unmounts once the field is empty; keep focus in the field.
            inputRef.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
