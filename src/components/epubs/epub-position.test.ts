import { describe, expect, it } from "vitest";
import {
  describeEpubPosition,
  formatEpubPosition,
  progressOf,
  resolveEpubJump,
} from "@/components/epubs/epub-position";

const PAGES = [
  { label: "i", href: "front.xhtml#pi" },
  { label: "1", href: "c1.xhtml#p1" },
  { label: "2", href: "c1.xhtml#p2" },
  { label: "412", href: "c9.xhtml#p412" },
];

describe("describeEpubPosition", () => {
  it("uses the print page when the book numbers its pages", () => {
    const position = describeEpubPosition(
      {
        pageItem: { label: "2" },
        location: { current: 10, next: 11, total: 1830 },
      },
      PAGES,
    );

    expect(position && formatEpubPosition(position)).toBe("Page 2 of 412");
  });

  it("counts locations from one otherwise", () => {
    const position = describeEpubPosition(
      { pageItem: null, location: { current: 411, next: 412, total: 1830 } },
      [],
    );

    expect(position && formatEpubPosition(position)).toBe(
      "Location 412 of 1830",
    );
  });

  it("never reports a location past the last", () => {
    const position = describeEpubPosition(
      { location: { current: 1830, next: 1830, total: 1830 } },
      [],
    );

    expect(position).toEqual({ kind: "location", current: 1830, total: 1830 });
  });
});

describe("resolveEpubJump", () => {
  const atPage = { kind: "page", label: "1", total: "412" } as const;
  const atLocation = { kind: "location", current: 1, total: 100 } as const;

  it("finds a print page by its label, roman numerals included", () => {
    expect(resolveEpubJump("412", atPage, PAGES)).toEqual({
      href: "c9.xhtml#p412",
    });
    expect(resolveEpubJump("I", atPage, PAGES)).toEqual({
      href: "front.xhtml#pi",
    });
  });

  it("turns a location into a fraction through the book", () => {
    expect(resolveEpubJump("51", atLocation, [])).toEqual({ fraction: 0.5 });
  });

  it.each(["", "abc", "0", "101", "3.5"])("rejects %j", (input) => {
    expect(resolveEpubJump(input, atLocation, [])).toBeNull();
  });

  it("rejects a page the book does not have", () => {
    expect(resolveEpubJump("999", atPage, PAGES)).toBeNull();
  });
});

describe("progressOf", () => {
  it("measures from the start of the visible text", () => {
    expect(
      progressOf({
        fraction: 0.6,
        location: { current: 50, next: 60, total: 100 },
      }),
    ).toBe(0.5);
  });

  it("falls back to the fraction and stays within the book", () => {
    expect(progressOf({ fraction: 1.2 })).toBe(1);
  });
});
