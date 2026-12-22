// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { restrictChapter } from "@/components/epubs/epub-book";

describe("restrictChapter", () => {
  it("restricts a chapter that has no head", () => {
    const type = "application/xhtml+xml";
    const markup =
      '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Text</p></body></html>';
    const chapter = new DOMParser().parseFromString(
      restrictChapter(markup, type),
      type,
    );

    expect(chapter.head.querySelector("meta")?.getAttribute("http-equiv")).toBe(
      "Content-Security-Policy",
    );
    expect(chapter.body.textContent).toBe("Text");
  });
});
