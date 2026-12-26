"use client";

import { SlidersHorizontalIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * The readers' view settings: a button that opens a panel rather than a
 * menu, so it stays open while the reader tries settings.
 *
 * @example <ViewSettingsPanel><PaperColorPicker … /></ViewSettingsPanel>
 */
export function ViewSettingsPanel({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10 sm:size-9"
          aria-label="View settings"
          title="View settings"
        >
          <SlidersHorizontalIcon aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="View settings"
        collisionPadding={8}
        sideOffset={8}
        className="grid w-72 gap-3.5 p-4 max-sm:w-[calc(100vw-1rem)] max-sm:gap-4"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
