"use client";

import { MinusIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import {
  EPUB_COLUMN_WIDTHS,
  EPUB_FONT_SCALE_MAX,
  EPUB_FONT_SCALE_MIN,
  EPUB_FONTS,
  type EpubViewSettings as Settings,
  stepFontScale,
} from "@/components/epubs/use-epub-view-memory";
import {
  PaperColorPicker,
  VIEW_SETTINGS_LABEL,
  VIEW_SETTINGS_SECTION_LABEL,
} from "@/components/reader/paper-colors";
import {
  PHONE_QUERY,
  useMediaQuery,
} from "@/components/reader/use-media-query";
import { ViewSettingsPanel } from "@/components/reader/view-settings-panel";
import { OptionSelect } from "@/components/shared/option-select";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/** Viewports where foliate-js only shows one page at a time. */
export const EPUB_SINGLE_PAGE_QUERY = `${PHONE_QUERY}, (orientation: portrait)`;

const EPUB_SINGLE_PAGE_LAYOUTS = [
  { id: "scrolled", label: "Scrolled" },
  { id: "paged", label: "Paged" },
] as const;

const EPUB_SPREAD_LAYOUTS = [
  { id: "scrolled", label: "Scrolled" },
  { id: "single", label: "1 page" },
  { id: "spread", label: "2 pages" },
] as const;

type EpubLayout =
  | (typeof EPUB_SINGLE_PAGE_LAYOUTS)[number]["id"]
  | (typeof EPUB_SPREAD_LAYOUTS)[number]["id"];

const LAYOUT_CHANGES: Record<EpubLayout, Partial<Settings>> = {
  scrolled: { flow: "scrolled" },
  paged: { flow: "paginated" },
  single: { flow: "paginated", pagesPerView: "1" },
  spread: { flow: "paginated", pagesPerView: "2" },
};

const FONT_OPTIONS = EPUB_FONTS.map((font) => ({
  value: font.id,
  label: font.label,
}));

interface SegmentedRowProps<Id extends string> {
  legend: string;
  choices: ReadonlyArray<{ id: Id; label: string }>;
  value: Id;
  disabled: boolean;
  onChange: (id: Id) => void;
}

function SegmentedRow<Id extends string>({
  legend,
  choices,
  value,
  disabled,
  onChange,
}: Readonly<SegmentedRowProps<Id>>) {
  return (
    <fieldset
      className={cn("min-w-0", disabled && "opacity-50")}
      disabled={disabled}
    >
      <legend className={cn(VIEW_SETTINGS_SECTION_LABEL, "mb-1.5")}>
        {legend}
      </legend>
      <div className="grid grid-flow-col auto-cols-fr rounded-lg border border-border bg-muted/50 p-1 dark:bg-background/70">
        {choices.map((choice) => {
          const selected = choice.id === value;
          return (
            <button
              key={choice.id}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(choice.id)}
              className={cn(
                "inline-flex h-9 items-center justify-center rounded-md border px-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none sm:h-7 sm:text-xs",
                selected
                  ? "border-border bg-card font-medium text-foreground dark:bg-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {choice.label}
            </button>
          );
        })}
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
        <MinusIcon aria-hidden weight="bold" className="size-4" />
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
        <PlusIcon aria-hidden weight="bold" className="size-4" />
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
  const singlePageOnly = useMediaQuery(EPUB_SINGLE_PAGE_QUERY);
  const layoutChoices: ReadonlyArray<{ id: EpubLayout; label: string }> =
    singlePageOnly ? EPUB_SINGLE_PAGE_LAYOUTS : EPUB_SPREAD_LAYOUTS;
  const layout: EpubLayout =
    settings.flow === "scrolled"
      ? "scrolled"
      : singlePageOnly
        ? "paged"
        : settings.pagesPerView === "1"
          ? "single"
          : "spread";

  return (
    <ViewSettingsPanel>
      {fixedLayout ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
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
      <Separator className="sm:hidden" />
      <PaperColorPicker
        legend="Page color"
        value={settings.paper}
        onChange={(paper) => onChange({ paper })}
      />
      <Separator />
      <div className="flex items-center justify-between gap-3">
        <span className={cn(VIEW_SETTINGS_LABEL, fixedLayout && "opacity-50")}>
          Font
        </span>
        <OptionSelect
          aria-label="Font"
          value={settings.font}
          options={FONT_OPTIONS}
          disabled={fixedLayout}
          className="w-40"
          onValueChange={(font) => onChange({ font })}
        />
      </div>
      <Separator />
      <div className="grid gap-3">
        <SegmentedRow
          legend="Layout"
          choices={layoutChoices}
          value={layout}
          disabled={fixedLayout}
          onChange={(next) => onChange(LAYOUT_CHANGES[next])}
        />
        <SegmentedRow
          legend="Column width"
          choices={EPUB_COLUMN_WIDTHS}
          value={settings.columnWidth}
          disabled={fixedLayout}
          onChange={(columnWidth) => onChange({ columnWidth })}
        />
      </div>
    </ViewSettingsPanel>
  );
}
