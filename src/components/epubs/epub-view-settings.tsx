"use client";

import { Minus, Plus } from "lucide-react";
import {
  EPUB_COLUMN_WIDTHS,
  EPUB_FLOWS,
  EPUB_FONT_SCALE_MAX,
  EPUB_FONT_SCALE_MIN,
  EPUB_FONTS,
  type EpubViewSettings as Settings,
  stepFontScale,
} from "@/components/epubs/use-epub-view-memory";
import {
  PaperColorPicker,
  VIEW_SETTINGS_LABEL,
} from "@/components/reader/paper-colors";
import { ViewSettingsPanel } from "@/components/reader/view-settings-panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChoiceRowProps<Id extends string> {
  legend: string;
  choices: ReadonlyArray<{ id: Id; label: string; title?: string }>;
  value: Id;
  disabled: boolean;
  gridClassName?: string;
  onChange: (id: Id) => void;
}

function ChoiceRow<Id extends string>({
  legend,
  choices,
  value,
  disabled,
  gridClassName,
  onChange,
}: Readonly<ChoiceRowProps<Id>>) {
  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend
        className={cn(VIEW_SETTINGS_LABEL, "mb-2", disabled && "opacity-50")}
      >
        {legend}
      </legend>
      <div
        className={cn("grid gap-2", gridClassName)}
        style={
          gridClassName
            ? undefined
            : { gridTemplateColumns: `repeat(${choices.length}, 1fr)` }
        }
      >
        {choices.map((choice) => (
          <Button
            key={choice.id}
            type="button"
            variant="outline"
            size="sm"
            title={choice.title}
            className={cn(
              "h-10 px-1 font-normal sm:h-8",
              choice.id === value && "bg-muted font-medium",
            )}
            aria-pressed={choice.id === value}
            onClick={() => onChange(choice.id)}
          >
            {choice.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Font size buttons; on phones they live in the settings panel, since the
 * reading bar has no room for them.
 *
 * @example <FontSizeButtons fontScale={100} disabled={false} onChange={setScale} />
 */
export function FontSizeButtons({
  fontScale,
  disabled,
  onChange,
  className,
  buttonClassName,
}: Readonly<{
  fontScale: number;
  disabled: boolean;
  onChange: (scale: number) => void;
  className?: string;
  buttonClassName?: string;
}>) {
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Smaller text"
        title="Smaller text"
        className={buttonClassName}
        disabled={disabled || fontScale <= EPUB_FONT_SCALE_MIN}
        onClick={() => onChange(stepFontScale(fontScale, -1))}
      >
        <Minus className="size-4" />
      </Button>
      <output
        aria-label="Text size"
        className={cn(
          "min-w-12 text-center text-sm tabular-nums",
          disabled && "opacity-50",
        )}
      >
        {fontScale}%
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Larger text"
        title="Larger text"
        className={buttonClassName}
        disabled={disabled || fontScale >= EPUB_FONT_SCALE_MAX}
        onClick={() => onChange(stepFontScale(fontScale, 1))}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}

interface EpubViewSettingsProps {
  settings: Settings;
  onChange: (change: Partial<Settings>) => void;
  /** Fixed-layout books place every page themselves. */
  fixedLayout: boolean;
}

/**
 * How the book looks: layout, paper, font, column width, and text size on
 * phones. A panel rather than a menu, so it stays open while trying settings.
 *
 * @example <EpubViewSettings settings={settings} onChange={change} fixedLayout={false} />
 */
export function EpubViewSettings({
  settings,
  onChange,
  fixedLayout,
}: Readonly<EpubViewSettingsProps>) {
  return (
    <ViewSettingsPanel>
      {fixedLayout ? (
        <p className="text-sm text-muted-foreground">
          This book has a fixed layout, so its pages keep their own size and
          arrangement.
        </p>
      ) : null}
      <div className="flex items-center justify-between sm:hidden">
        <span className={cn(VIEW_SETTINGS_LABEL, fixedLayout && "opacity-50")}>
          Text size
        </span>
        <FontSizeButtons
          fontScale={settings.fontScale}
          disabled={fixedLayout}
          onChange={(fontScale) => onChange({ fontScale })}
          buttonClassName="size-10"
        />
      </div>
      <ChoiceRow
        legend="Layout"
        choices={EPUB_FLOWS}
        value={settings.flow}
        disabled={fixedLayout}
        onChange={(flow) => onChange({ flow })}
      />
      <PaperColorPicker
        legend="Page color"
        value={settings.paper}
        onChange={(paper) => onChange({ paper })}
      />
      <ChoiceRow
        legend="Font"
        choices={EPUB_FONTS}
        value={settings.font}
        disabled={fixedLayout}
        gridClassName="grid-cols-2 [&>:first-child]:col-span-2"
        onChange={(font) => onChange({ font })}
      />
      <ChoiceRow
        legend="Column width"
        choices={EPUB_COLUMN_WIDTHS}
        value={settings.columnWidth}
        disabled={fixedLayout}
        onChange={(columnWidth) => onChange({ columnWidth })}
      />
    </ViewSettingsPanel>
  );
}
