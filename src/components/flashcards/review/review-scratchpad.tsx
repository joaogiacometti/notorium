"use client";

import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  CursorIcon,
  EraserIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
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
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { IconComponent } from "@/components/shared/icon-component";
import {
  ToolbarButton,
  ToolbarDivider,
} from "@/components/shared/toolbar-button";
import { moveToolbarFocus } from "@/components/shared/toolbar-focus";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ReviewScratchpadProps {
  controls: ReviewScratchpadControls;
  /** Changes with each card (and grade), so each starts blank. */
  inkKey: string;
  /** Off while a dialog or the shortcuts help owns the keyboard. */
  keysEnabled: boolean;
}

const tools: { tool: ScratchpadTool; icon: IconComponent; label: string }[] = [
  { tool: "select", icon: CursorIcon, label: "Select" },
  { tool: "pen", icon: CONCEPT_ICONS.draw, label: "Pen" },
  { tool: "eraser", icon: EraserIcon, label: "Eraser" },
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
              <ToolbarButton
                className="rounded-full"
                key={tool}
                icon={icon}
                label={label}
                shortcutId={`flashcard-scratchpad-${tool}`}
                pressed={controls.tool === tool}
                onClick={() => controls.setTool(tool)}
              />
            ))}
            <ToolbarDivider />
            <ToolbarButton
              className="rounded-full"
              icon={ArrowUUpLeftIcon}
              label="Undo ink"
              shortcutId="flashcard-scratchpad-undo"
              disabled={ink.past.length === 0}
              onClick={() => setInk(undoInk)}
            />
            <ToolbarButton
              className="rounded-full"
              icon={ArrowUUpRightIcon}
              label="Redo ink"
              shortcutId="flashcard-scratchpad-redo"
              disabled={ink.future.length === 0}
              onClick={() => setInk(redoInk)}
            />
            {/* With a selection, the bin deletes just that (touch has no Delete key). */}
            <ToolbarButton
              className="rounded-full"
              icon={TrashIcon}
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
            <ToolbarButton
              className="rounded-full"
              icon={XIcon}
              bold
              label="Close scratchpad"
              shortcutId="flashcard-scratchpad-toggle"
              onClick={controls.close}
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
