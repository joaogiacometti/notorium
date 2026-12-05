import type { EpubColumnWidth } from "@/components/epubs/use-epub-view-memory";
import type { PaperColor } from "@/components/reader/paper-colors";

/** The page and text colors of a paper, read from the app's CSS variables. */
interface PaperInk {
  paper: string;
  ink: string;
}

/** Widest a text column grows, in CSS pixels, for each width setting. */
export const EPUB_COLUMN_WIDTH_PX: Record<EpubColumnWidth, number> = {
  narrow: 560,
  medium: 720,
  wide: 960,
};

/**
 * The paper's colors as globals.css defines them (`--paper-*`).
 * @example readPaperInk("sepia"); // { paper: "oklch(…)", ink: "oklch(…)" }
 */
export function readPaperInk(paper: PaperColor): PaperInk {
  const style = getComputedStyle(document.documentElement);
  return {
    paper: style.getPropertyValue(`--paper-${paper}`).trim(),
    ink: style.getPropertyValue(`--paper-${paper}-ink`).trim(),
  };
}

/**
 * CSS foliate-js adds to every chapter. Text scales from the book's own
 * sizes. Paper colors the page; on a dark paper the book's text colors would
 * be unreadable, so text takes the paper's ink there.
 *
 * @example buildBookStyles({ fontScale: 120, paper: "dark", colors });
 */
export function buildBookStyles({
  fontScale,
  paper,
  colors,
}: {
  fontScale: number;
  paper: PaperColor;
  colors: PaperInk;
}): string {
  const dark = paper === "dark";
  const rules = [
    `html { color-scheme: ${dark ? "dark" : "light"}; font-size: ${fontScale}% !important; }`,
    `html, body { background: ${colors.paper} !important; color: ${colors.ink}; }`,
    "img, svg, video { max-width: 100%; }",
  ];
  if (dark) {
    rules.push(
      "body * { color: inherit !important; background-color: transparent !important; border-color: currentColor !important; }",
      "a:link, a:visited { color: oklch(0.8 0.1 250) !important; }",
    );
  }
  return rules.join("\n");
}
