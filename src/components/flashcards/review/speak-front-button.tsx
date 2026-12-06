"use client";

import { Volume2 } from "lucide-react";
import type { FrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatShortcutKeys, shortcutRegistry } from "@/lib/shortcuts/registry";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";

const speakShortcutKeys =
  shortcutRegistry.find((shortcut) => shortcut.id === "flashcard-speak-front")
    ?.keys ?? [];

/**
 * Reads the front aloud. Disabled, with the reason in its tooltip, when the
 * browser has no speech synthesis.
 *
 * @example <SpeakFrontButton speech={{ status: "ready", speak }} />
 */
export function SpeakFrontButton({
  speech,
}: Readonly<{ speech: Exclude<FrontSpeech, { status: "off" }> }>) {
  const isMac = useIsMac();
  const ready = speech.status === "ready";
  const label = ready
    ? "Read front aloud"
    : "Reading aloud isn't available in this browser";
  const shortcutLabel = formatShortcutKeys(speakShortcutKeys, isMac)[0];

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* The span hosts the tooltip even when the button is disabled, and
              overlaps the face padding so the label row keeps its height. */}
          <span
            className="-my-2 -mr-2 inline-flex"
            // A disabled button cannot take focus; the span does, so keyboard
            // users still reach the reason.
            tabIndex={ready ? undefined : 0}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              aria-keyshortcuts={ready ? "Alt+S" : undefined}
              disabled={!ready}
              onClick={ready ? speech.speak : undefined}
            >
              <Volume2 className="size-4" />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {ready && shortcutLabel ? `${label} (${shortcutLabel})` : label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
