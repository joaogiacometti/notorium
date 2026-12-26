"use client";

import type { IconComponent } from "@/components/shared/icon-component";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { shortcutLabel } from "@/lib/shortcuts/format";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

interface ToolbarButtonProps {
  icon: IconComponent;
  /** Set for a thin mark (plus, close), which fades at regular weight. */
  bold?: boolean;
  label: string;
  /** The registered shortcut its tooltip names. */
  shortcutId?: string;
  /** Set on a tool that can be the active one. */
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}

/**
 * An icon button in a drawing surface's floating toolbar, with its name and
 * shortcut in a tooltip.
 *
 * @example <ToolbarButton icon={ArrowUUpLeftIcon} label="Undo" shortcutId="concept-map-undo" onClick={undo} />
 */
export function ToolbarButton({
  icon: Icon,
  bold,
  label,
  shortcutId,
  pressed,
  disabled,
  className,
  onClick,
}: Readonly<ToolbarButtonProps>) {
  const isMac = useIsMac();
  const shortcut = shortcutId && shortcutLabel(shortcutId, isMac);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={pressed ? "secondary" : "ghost"}
          size="icon"
          className={cn(
            pressed === false && "text-muted-foreground hover:text-foreground",
            className,
          )}
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
        >
          <Icon
            aria-hidden
            weight={bold ? "bold" : undefined}
            className={bold ? "size-4" : undefined}
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {shortcut ? `${label} (${shortcut})` : label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Sets groups of a floating toolbar's buttons apart. */
export function ToolbarDivider() {
  return (
    <Separator
      orientation="vertical"
      className="mx-0.5 data-[orientation=vertical]:h-5"
    />
  );
}
