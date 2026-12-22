import type {
  EpubColumnWidth,
  EpubFont,
} from "@/components/epubs/use-epub-view-memory";
import type { PaperColor } from "@/components/reader/paper-colors";

/** The page and text colors of a paper, read from the app's CSS variables. */
interface PaperInk {
  paper: string;
  ink: string;
}

interface BookFontFace {
  file: string;
  weight: string;
  style: "normal" | "italic";
  unicodeRange?: string;
}

interface BookFont {
  family: string;
  faces: readonly BookFontFace[];
}

const ATKINSON_LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const ATKINSON_LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

type OverrideFont = Exclude<EpubFont, "original">;

const BOOK_FONTS: Record<OverrideFont, BookFont> = {
  atkinson: {
    family: "Atkinson Hyperlegible Next",
    faces: [
      {
        file: "atkinson-hyperlegible-next-latin-ext-wght-normal.woff2",
        weight: "200 800",
        style: "normal",
        unicodeRange: ATKINSON_LATIN_EXT,
      },
      {
        file: "atkinson-hyperlegible-next-latin-wght-normal.woff2",
        weight: "200 800",
        style: "normal",
        unicodeRange: ATKINSON_LATIN,
      },
      {
        file: "atkinson-hyperlegible-next-latin-ext-wght-italic.woff2",
        weight: "200 800",
        style: "italic",
        unicodeRange: ATKINSON_LATIN_EXT,
      },
      {
        file: "atkinson-hyperlegible-next-latin-wght-italic.woff2",
        weight: "200 800",
        style: "italic",
        unicodeRange: ATKINSON_LATIN,
      },
    ],
  },
  opendyslexic: {
    family: "OpenDyslexic",
    faces: [
      {
        file: "opendyslexic-latin-400-normal.woff2",
        weight: "400",
        style: "normal",
      },
      {
        file: "opendyslexic-latin-400-italic.woff2",
        weight: "400",
        style: "italic",
      },
      {
        file: "opendyslexic-latin-700-normal.woff2",
        weight: "700",
        style: "normal",
      },
      {
        file: "opendyslexic-latin-700-italic.woff2",
        weight: "700",
        style: "italic",
      },
    ],
  },
};

// Monospace code, MathML, and SVG diagrams keep their own typefaces when the
// reader overrides the book's prose font.
const FONT_OVERRIDE_SELECTOR =
  "body *:not(code, code *, pre, pre *, kbd, kbd *, samp, samp *, tt, tt *, math, math *, svg, svg *)";

// Zoom also scales text a book sizes in `px`, as Readium CSS does. On iOS it
// needs patches there, so iOS scales the root font size instead.
const ZOOM_SUPPORT =
  "@supports (zoom: 1) and (not (-webkit-touch-callout: none))";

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

// Chapters render inside `blob:` iframes, so font URLs must include the app
// origin to resolve against `font-src 'self'`.
function buildFontFaceRules(font: BookFont, origin: string): string[] {
  const base = origin.replace(/\/$/, "");
  return font.faces.map((face) => {
    const declarations = [
      `font-family: "${font.family}"`,
      `font-style: ${face.style}`,
      `font-weight: ${face.weight}`,
      "font-display: swap",
      `src: url("${base}/fonts/${face.file}") format("woff2")`,
    ];
    if (face.unicodeRange) {
      declarations.push(`unicode-range: ${face.unicodeRange}`);
    }
    return `@font-face { ${declarations.join("; ")}; }`;
  });
}

/**
 * CSS foliate-js adds to every chapter. Text scales from the book's own
 * sizes. Paper colors the page; on a dark paper the book's text colors would
 * be unreadable, so text takes the paper's ink there. A chosen reading font
 * replaces prose typography while leaving code, math, and SVG text alone.
 *
 * @example buildBookStyles({ fontScale: 120, font: "opendyslexic", paper: "dark", colors, origin: "https://example.com" });
 */
export function buildBookStyles({
  fontScale,
  font,
  paper,
  colors,
  origin,
}: {
  fontScale: number;
  font: EpubFont;
  paper: PaperColor;
  colors: PaperInk;
  origin: string;
}): string {
  const dark = paper === "dark";
  const zoom = fontScale / 100;
  const bookFont = font === "original" ? null : BOOK_FONTS[font];
  const rules = [
    ...(bookFont ? buildFontFaceRules(bookFont, origin) : []),
    `html { color-scheme: ${dark ? "dark" : "light"}; font-size: ${fontScale}% !important; }`,
    // Images keep their size, so they still fit the page; those sized in `em`,
    // like symbols inside a line, grow with the text. Parts of a drawing are
    // left alone, or Firefox would shrink them twice.
    `${ZOOM_SUPPORT} {
      html { font-size: 100% !important; }
      body { zoom: ${zoom} !important; }
      :is(img, svg, video):not(svg *) { zoom: ${1 / zoom} !important; font-size: ${zoom}em; }
    }`,
    `html, body { background: ${colors.paper} !important; color: ${colors.ink}; }`,
    "img, svg, video { max-width: 100%; }",
  ];
  if (bookFont) {
    rules.push(
      `html, body { font-family: "${bookFont.family}", system-ui, -apple-system, sans-serif !important; }`,
      `${FONT_OVERRIDE_SELECTOR} { font-family: inherit !important; }`,
    );
  }
  if (dark) {
    rules.push(
      `body { color: ${colors.ink} !important; }`,
      "body * { color: inherit !important; background-color: transparent !important; border-color: currentColor !important; }",
      "a:link, a:visited { color: oklch(0.8 0.1 250) !important; }",
    );
  }
  return rules.join("\n");
}
