import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** One key or chord, as shown in shortcut lists. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "pointer-events-none inline-flex h-6 min-w-6 select-none items-center justify-center gap-1 rounded-md border border-b-2 bg-muted px-1.5 font-mono text-xs font-semibold text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
