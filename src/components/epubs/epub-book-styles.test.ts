// @vitest-environment jsdom

import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildBookStyles } from "@/components/epubs/epub-book-styles";
import { EPUB_FONTS } from "@/components/epubs/use-epub-view-memory";

const COLORS = { paper: "oklch(1 0 0)", ink: "oklch(0.21 0 0)" };
const ORIGIN = "https://notorium.test";
const PUBLIC_DIR = path.resolve(import.meta.dirname, "../../../public");

function extractFontUrls(css: string): string[] {
  return Array.from(css.matchAll(/url\("([^"]+)"\)/g), (match) => match[1]);
}

describe("buildBookStyles", () => {
  let styleEl: HTMLStyleElement | null = null;
  let chapterEl: HTMLDivElement | null = null;

  afterEach(() => {
    styleEl?.remove();
    chapterEl?.remove();
    styleEl = null;
    chapterEl = null;
  });

  function mountChapter(css: string) {
    styleEl = document.createElement("style");
    styleEl.textContent = css;
    document.head.append(styleEl);

    chapterEl = document.createElement("div");
    chapterEl.innerHTML = `
      <p id="prose" style="font-family: PublisherFont">Readable text</p>
      <pre id="pre"><code id="code"><span id="token">const x = 1;</span></code></pre>
      <kbd id="kbd">Ctrl</kbd>
      <math id="math"><mi id="mi">x</mi></math>
      <svg id="svg"><text id="svg-text">Diagram</text></svg>
    `;
    document.body.append(chapterEl);
  }

  it("leaves the book's own typography untouched for Original", () => {
    const css = buildBookStyles({
      fontScale: 100,
      font: "original",
      paper: "original",
      colors: COLORS,
      origin: ORIGIN,
    });

    expect(css).not.toContain("@font-face");
    expect(css).not.toContain("font-family");
  });

  it("serves every self-hosted font file from public/fonts/ with an absolute origin URL", () => {
    for (const { id: font } of EPUB_FONTS) {
      if (font === "original") continue;
      const css = buildBookStyles({
        fontScale: 100,
        font,
        paper: "original",
        colors: COLORS,
        origin: `${ORIGIN}/`,
      });
      const urls = extractFontUrls(css);

      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) {
        expect(url.startsWith(`${ORIGIN}/fonts/`)).toBe(true);
        const relativePath = url.slice(ORIGIN.length + 1);
        expect(existsSync(path.join(PUBLIC_DIR, relativePath))).toBe(true);
      }
    }
  });

  it("shows light text on dark paper even when the book colors its body", () => {
    mountChapter(
      buildBookStyles({
        fontScale: 100,
        font: "original",
        paper: "dark",
        colors: { paper: "rgb(0, 0, 0)", ink: "rgb(238, 238, 238)" },
        origin: ORIGIN,
      }),
    );
    document.body.style.color = "rgb(17, 17, 17)";

    expect(getComputedStyle(document.body).color).toBe("rgb(238, 238, 238)");
    document.body.removeAttribute("style");
  });

  it("overrides publisher prose fonts while preserving code, math, and SVG text", () => {
    const css = buildBookStyles({
      fontScale: 100,
      font: "opendyslexic",
      paper: "original",
      colors: COLORS,
      origin: ORIGIN,
    });
    mountChapter(css);

    expect(getComputedStyle(document.body).fontFamily).toContain(
      "OpenDyslexic",
    );

    const overrideLine = css
      .split("\n")
      .find((line) => line.includes("font-family: inherit !important;"));
    expect(overrideLine).toBeDefined();
    const selector = overrideLine?.split("{")[0]?.trim() ?? "";

    expect(document.getElementById("prose")?.matches(selector)).toBe(true);
    for (const preserved of [
      "pre",
      "code",
      "token",
      "kbd",
      "math",
      "mi",
      "svg",
      "svg-text",
    ]) {
      expect(document.getElementById(preserved)?.matches(selector)).toBe(false);
    }
  });
});
