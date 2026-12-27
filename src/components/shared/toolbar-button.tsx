"use client";

import type { ReactNode } from "react";
import type { IconComponent } from "@/components/shared/icon-component";
import { moveToolbarFocus } from "@/components/shared/toolbar-focus";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { labelWithShortcut } from "@/lib/shortcuts/format";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

/**
 * A drawing surface's row of `ToolbarButton`s, which the arrow keys move
 * through. The caller styles what it sits on.
 *
 * @example <Toolbar label="Picture" className="border-b"><ToolbarButton … /></Toolbar>
 */
export function Toolbar({
  label,
  className,
  children,
}: Readonly<{ label: string; className?: string; children: ReactNode }>) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      onKeyDown={moveToolbarFocus}
      className={cn("flex items-center gap-0.5", className)}
    >
      {children}
    </div>
  );
}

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
        {labelWithShortcut(label, shortcutId, isMac)}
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
