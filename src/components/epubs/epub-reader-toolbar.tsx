"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import { type FormEvent, useState } from "react";
import {
  type EpubJumpTarget,
  type EpubPosition,
  type EpubPrintPage,
  formatEpubPosition,
  resolveEpubJump,
} from "@/components/epubs/epub-position";
import {
  EpubViewSettings,
  FontSizeButtons,
} from "@/components/epubs/epub-view-settings";
import type { EpubViewSettings as Settings } from "@/components/epubs/use-epub-view-memory";
import {
  ContentsToggleButton,
  ReaderBackButton,
} from "@/components/reader/reader-toolbar-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface EpubReaderToolbarProps {
  position: EpubPosition | null;
  printPages: readonly EpubPrintPage[];
  chapter: string | null;
  onJump: (target: EpubJumpTarget) => void;
  /** Pages in the paged layout, chapters in the scrolled one. */
  stepUnit: "page" | "chapter";
  onPrevious: () => void;
  onNext: () => void;
  /** False at the book's first or last page or chapter. */
  canGoPrevious: boolean;
  canGoNext: boolean;
  canGoBack: boolean;
  onGoBack: () => void;
  contentsOpen: boolean;
  onToggleContents: () => void;
  settings: Settings;
  onSettingsChange: (change: Partial<Settings>) => void;
  fixedLayout: boolean;
}

export function EpubReaderToolbar({
  position,
  printPages,
  chapter,
  onJump,
  stepUnit,
  onPrevious,
  onNext,
  canGoPrevious,
  canGoNext,
  canGoBack,
  onGoBack,
  contentsOpen,
  onToggleContents,
  settings,
  onSettingsChange,
  fixedLayout,
}: Readonly<EpubReaderToolbarProps>) {
  return (
    <fieldset
      aria-label="EPUB reading controls"
      className="flex min-w-0 items-center justify-between gap-1 sm:gap-2"
    >
      <div className="flex min-w-0 items-center sm:gap-1">
        <ContentsToggleButton
          contentsId="epub-table-of-contents"
          open={contentsOpen}
          onToggle={onToggleContents}
        />
        <ReaderBackButton canGoBack={canGoBack} onGoBack={onGoBack} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Previous ${stepUnit}`}
          title={`Previous ${stepUnit}`}
          className="size-10 sm:size-9"
          disabled={!canGoPrevious}
          onClick={onPrevious}
        >
          <CaretLeftIcon aria-hidden weight="bold" className="size-4" />
        </Button>
        {position ? (
          <PositionField
            key={formatEpubPosition(position)}
            position={position}
            printPages={printPages}
            onJump={onJump}
          />
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Next ${stepUnit}`}
          title={`Next ${stepUnit}`}
          className="size-10 sm:size-9"
          disabled={!canGoNext}
          onClick={onNext}
        >
          <CaretRightIcon aria-hidden weight="bold" className="size-4" />
        </Button>
        {chapter ? (
          <p
            className="hidden min-w-0 truncate px-2 text-sm text-muted-foreground md:block"
            title={chapter}
          >
            {chapter}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <FontSizeButtons
          fontScale={settings.fontScale}
          disabled={fixedLayout}
          onChange={(fontScale) => onSettingsChange({ fontScale })}
          className="hidden sm:flex"
        />
        <EpubViewSettings
          settings={settings}
          onChange={onSettingsChange}
          fixedLayout={fixedLayout}
        />
      </div>
    </fieldset>
  );
}

interface PositionFieldProps {
  position: EpubPosition;
  printPages: readonly EpubPrintPage[];
  onJump: (target: EpubJumpTarget) => void;
}

// Keyed by the position, so the draft resets whenever reading moves on.
function PositionField({
  position,
  printPages,
  onJump,
}: Readonly<PositionFieldProps>) {
  const current =
    position.kind === "page" ? position.label : String(position.current);
  const [draft, setDraft] = useState(current);
  const noun = position.kind === "page" ? "Page" : "Location";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = resolveEpubJump(draft, position, printPages);
    if (!target) {
      setDraft(current);
      return;
    }
    onJump(target);
  }

  return (
    <form
      onSubmit={handleSubmit}
      title={formatEpubPosition(position)}
      className="flex items-center gap-1.5 text-sm text-muted-foreground"
    >
      <span className="hidden text-xs lg:inline">{noun}</span>
      <Input
        aria-label={`${noun} number`}
        inputMode={position.kind === "page" ? "text" : "numeric"}
        enterKeyHint="go"
        className="h-10 w-14 px-1 text-center text-base tabular-nums sm:h-8 sm:w-16 sm:text-sm"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => setDraft(current)}
      />
      <span className="whitespace-nowrap text-xs tabular-nums sm:text-sm">
        of {position.total}
      </span>
    </form>
  );
}
