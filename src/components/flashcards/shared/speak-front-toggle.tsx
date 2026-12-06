"use client";

import { Volume2, VolumeOff } from "lucide-react";
import {
  Controller,
  type FieldPath,
  type UseFormReturn,
} from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { cn } from "@/lib/utils";

const label = "Read front aloud in review";

/**
 * Opts the card into reading its front aloud during review. Sits where review
 * shows its speaker button, so the two read as one control.
 *
 * @example <SpeakFrontToggle form={form} idPrefix="card" />
 */
export function SpeakFrontToggle<TValues extends FlashcardFormValues>({
  form,
  idPrefix,
}: Readonly<{ form: UseFormReturn<TValues>; idPrefix: string }>) {
  return (
    <Controller
      name={"speakFront" as FieldPath<TValues>}
      control={form.control}
      render={({ field }) => {
        const on = field.value === true;
        const Icon = on ? Volume2 : VolumeOff;
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  id={`${idPrefix}-speak-front`}
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  // Overlaps the face padding so the label row keeps its height.
                  className={cn(
                    "-my-2 -mr-2",
                    on ? "text-primary" : "text-muted-foreground",
                  )}
                  aria-label={label}
                  aria-pressed={on}
                  onClick={() => field.onChange(!on)}
                >
                  <Icon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{`${label}: ${on ? "on" : "off"}`}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        );
      }}
    />
  );
}
