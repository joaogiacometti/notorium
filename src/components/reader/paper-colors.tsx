"use client";

import { cn } from "@/lib/utils";

const PAPER_COLORS = [
  { id: "original", label: "Original" },
  { id: "sepia", label: "Sepia" },
  { id: "green", label: "Green" },
  { id: "dark", label: "Dark" },
] as const;

/** The paper a reader shows its material on; values live in globals.css. */
export type PaperColor = (typeof PAPER_COLORS)[number]["id"];

/**
 * @example isPaperColor("sepia"); // true
 */
export function isPaperColor(value: unknown): value is PaperColor {
  return PAPER_COLORS.some((paper) => paper.id === value);
}

/** Inline row labels (Font, Trim margins) in the readers' view settings panels. */
export const VIEW_SETTINGS_LABEL = "text-sm font-medium";

/** Quiet section headings above swatch and segmented rows in view settings. */
export const VIEW_SETTINGS_SECTION_LABEL =
  "text-xs font-medium text-muted-foreground";

/**
 * Swatches for the reader's paper color, each previewing its paper and ink.
 *
 * @example
 * <PaperColorPicker legend="Page color" value={paper} onChange={setPaper} />
 */
export function PaperColorPicker({
  legend,
  value,
  onChange,
}: Readonly<{
  legend: string;
  value: PaperColor;
  onChange: (paper: PaperColor) => void;
}>) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn(VIEW_SETTINGS_SECTION_LABEL, "mb-2")}>
        {legend}
      </legend>
      <div className="grid grid-cols-4 gap-2">
        {PAPER_COLORS.map((paper) => {
          const selected = paper.id === value;
          return (
            <button
              key={paper.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(paper.id)}
              className="group grid gap-1.5 rounded-md text-xs outline-none max-sm:text-sm"
            >
              <span
                aria-hidden
                data-paper-swatch={paper.id}
                className={cn(
                  "flex h-10 items-center justify-center rounded-md border border-foreground/15 text-sm font-medium transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring",
                  selected && "border-primary ring-1 ring-primary",
                )}
              >
                Aa
              </span>
              <span
                className={
                  selected
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                }
              >
                {paper.label}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
