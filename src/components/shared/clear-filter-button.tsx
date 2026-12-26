"use client";

import { XIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/**
 * Trigger classes for a filter set away from its default: the selected fill
 * and weight, room on the right, and its own chevron hidden so the clear
 * button takes its place.
 */
export const clearableTriggerClass =
  "bg-muted font-medium dark:bg-muted pr-9 [&>svg:last-child]:hidden";

/**
 * Returns a filter or search to its default. It sits at the control's right
 * edge, so the wrapper must be `relative`; a picker trigger also takes
 * `clearableTriggerClass`.
 *
 * @example
 * <div className="relative"><Trigger className={clearableTriggerClass} /><ClearFilterButton label="Clear folder filter" onClear={reset} /></div>
 */
export function ClearFilterButton({
  label,
  onClear,
}: Readonly<{ label: string; onClear: () => void }>) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            onClick={onClear}
            className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
          >
            <XIcon aria-hidden weight="bold" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
