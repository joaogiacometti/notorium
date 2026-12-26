"use client";

import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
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
 * Opens the scratchpad from the review header: an icon button like its
 * neighbours, named "Draw" in its label and tooltip.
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
            size="icon"
            className={cn(
              !open && "text-muted-foreground hover:text-foreground",
            )}
            aria-label="Draw"
            aria-pressed={open}
            aria-keyshortcuts="Alt+W"
            disabled={disabled}
            onClick={onToggle}
          >
            <CONCEPT_ICONS.draw className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {shortcutLabel ? `Draw (${shortcutLabel})` : "Draw"}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
