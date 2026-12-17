"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { shortcutLabel as getShortcutLabel } from "@/lib/shortcuts/format";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

/**
 * Opens the scratchpad from the review header. Phones show its "Draw" label,
 * since a pencil alone is not a universal icon.
 *
 * @example <ReviewScratchpadToggle open={open} onToggle={toggle} />
 */
export function ReviewScratchpadToggle({
  open,
  disabled = false,
  onToggle,
}: Readonly<{ open: boolean; disabled?: boolean; onToggle: () => void }>) {
  const isMac = useIsMac();
  const shortcutLabel = getShortcutLabel("flashcard-scratchpad-toggle", isMac);

  return (
    <TooltipProvider delayDuration={500}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={open ? "secondary" : "ghost"}
            className={cn(
              // The size variant pads icon buttons with `has-[>svg]:px-3`.
              "has-[>svg]:px-2.5 sm:w-9 sm:has-[>svg]:px-0",
              !open && "text-muted-foreground hover:text-foreground",
            )}
            aria-pressed={open}
            aria-keyshortcuts="Alt+W"
            disabled={disabled}
            onClick={onToggle}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <span className="sm:sr-only">Draw</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {shortcutLabel ? `Draw (${shortcutLabel})` : "Draw"}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
