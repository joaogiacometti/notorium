"use client";

import type { LucideIcon } from "lucide-react";
import {
  Eraser,
  MousePointer2,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  clearInk,
  type InkStroke,
  redoInk,
  strokeToSvgPath,
  undoInk,
  visibleStrokes,
} from "@/components/flashcards/review/scratchpad-ink";
import {
  deleteSelection,
  selectionBox,
} from "@/components/flashcards/review/scratchpad-selection";
import { useEraserTrail } from "@/components/flashcards/review/use-eraser-trail";
import type {
  ReviewScratchpadControls,
  ScratchpadTool,
} from "@/components/flashcards/review/use-review-scratchpad";
import { useScratchpadInput } from "@/components/flashcards/review/use-scratchpad-input";
import { moveToolbarFocus } from "@/components/shared/toolbar-focus";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { shortcutLabel } from "@/lib/shortcuts/format";
import { useIsMac } from "@/lib/shortcuts/use-is-mac";
import { cn } from "@/lib/utils";

interface ReviewScratchpadProps {
  controls: ReviewScratchpadControls;
  /** Changes with each card (and grade), so each starts blank. */
  inkKey: string;
  /** Off while a dialog or the shortcuts help owns the keyboard. */
  keysEnabled: boolean;
}

const tools: { tool: ScratchpadTool; icon: LucideIcon; label: string }[] = [
  { tool: "select", icon: MousePointer2, label: "Select" },
  { tool: "pen", icon: Pencil, label: "Pen" },
  { tool: "eraser", icon: Eraser, label: "Eraser" },
];

/**
 * Ink drawn over the review page to recall an answer by writing it. Each card
 * starts blank, and nothing is saved. It stays mounted across cards, so the
 * toolbar only animates in when the scratchpad opens.
 *
 * @example <ReviewScratchpad inkKey={card.id} controls={scratchpad} keysEnabled />
 */
export function ReviewScratchpad({
  controls,
  inkKey,
  keysEnabled,
}: Readonly<ReviewScratchpadProps>) {
  const trail = useEraserTrail();
  const [ink, setInk] = useScratchpadInput(
    controls,
    keysEnabled,
    trail,
    inkKey,
  );
  const selecting = controls.tool === "select";
  const box = selecting ? selectionBox(ink) : null;
  // A boolean, so the toolbar is not rebuilt as the box moves.
  const hasSelection = box !== null;

  return (
    <>
      {/* Fills the review page. Ink is measured from its top centre, where
          the card sits, so it moves with the card as the page resizes. */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-raised size-full text-foreground"
      >
        <svg aria-hidden="true" x="50%" overflow="visible">
          {visibleStrokes(ink).map(({ stroke, erasing }) => (
            <InkPath
              key={stroke.id}
              stroke={stroke}
              complete
              erasing={erasing}
            />
          ))}
          {ink.draft ? <InkPath stroke={ink.draft} complete={false} /> : null}
          <path ref={trail.pathRef} className="fill-muted-foreground/40" />
          {box ? (
            <rect
              {...box}
              rx={4}
              fill="none"
              strokeDasharray="4 4"
              className="stroke-primary"
            />
          ) : null}
          {selecting && ink.marquee ? (
            <rect {...ink.marquee} className="fill-primary/10 stroke-primary" />
          ) : null}
        </svg>
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-raised flex justify-center px-3">
        <div
          role="toolbar"
          aria-label="Scratchpad"
          aria-orientation="horizontal"
          data-scratchpad-toolbar=""
          // globals.css keys the review page's cursor on the tool.
          data-scratchpad-tool={controls.tool}
          onKeyDown={moveToolbarFocus}
          className="pointer-events-auto flex items-center gap-1 rounded-full border bg-card p-1 shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-200"
        >
          <TooltipProvider delayDuration={500}>
            {tools.map(({ tool, icon, label }) => (
              <ToolButton
                key={tool}
                icon={icon}
                label={label}
                shortcutId={`flashcard-scratchpad-${tool}`}
                pressed={controls.tool === tool}
                onClick={() => controls.setTool(tool)}
              />
            ))}
            <ToolbarDivider />
            <ToolButton
              icon={Undo2}
              label="Undo ink"
              shortcutId="flashcard-scratchpad-undo"
              disabled={ink.past.length === 0}
              onClick={() => setInk(undoInk)}
            />
            <ToolButton
              icon={Redo2}
              label="Redo ink"
              shortcutId="flashcard-scratchpad-redo"
              disabled={ink.future.length === 0}
              onClick={() => setInk(redoInk)}
            />
            {/* With a selection, the bin deletes just that (touch has no Delete key). */}
            <ToolButton
              icon={Trash2}
              label={hasSelection ? "Delete selection" : "Clear ink"}
              shortcutId={
                hasSelection
                  ? "flashcard-scratchpad-delete-selection"
                  : "flashcard-scratchpad-clear"
              }
              disabled={!hasSelection && ink.strokes.length === 0}
              onClick={() => setInk(hasSelection ? deleteSelection : clearInk)}
            />
            <ToolbarDivider />
            <ToolButton
              icon={X}
              label="Close scratchpad"
              shortcutId="flashcard-scratchpad-toggle"
              onClick={controls.toggle}
            />
          </TooltipProvider>
        </div>
      </div>
    </>
  );
}

// Its own component so the compiler skips finished strokes while one is drawn.
function InkPath({
  stroke,
  complete,
  erasing = false,
}: Readonly<{ stroke: InkStroke; complete: boolean; erasing?: boolean }>) {
  return (
    <path
      d={strokeToSvgPath(stroke, complete)}
      fill="currentColor"
      // Faded until the eraser lifts and removes it.
      className={cn(
        "motion-safe:transition-opacity motion-safe:duration-150",
        erasing && "opacity-25",
      )}
    />
  );
}

function ToolbarDivider() {
  return (
    <Separator
      orientation="vertical"
      className="mx-0.5 data-[orientation=vertical]:h-5"
    />
  );
}

interface ToolButtonProps {
  icon: LucideIcon;
  label: string;
  shortcutId: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function ToolButton({
  icon: Icon,
  label,
  shortcutId,
  pressed,
  disabled = false,
  onClick,
}: Readonly<ToolButtonProps>) {
  const isMac = useIsMac();
  const shortcut = shortcutLabel(shortcutId, isMac);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={pressed ? "secondary" : "ghost"}
          size="icon"
          className={cn(
            "rounded-full",
            pressed === false && "text-muted-foreground hover:text-foreground",
          )}
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
        >
          <Icon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {shortcut ? `${label} (${shortcut})` : label}
      </TooltipContent>
    </Tooltip>
  );
}
