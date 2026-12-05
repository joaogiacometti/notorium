// "Page X of Y" for a book whose pages reflow. Publisher page numbers (an
// EPUB page list, matching the print edition) are real pages and win when the
// book has them; otherwise the reader shows foliate-js locations, fixed-size
// stretches of text that stay put across fonts, widths, and devices.

export type EpubPosition =
  | { kind: "page"; label: string; total: string }
  | { kind: "location"; current: number; total: number };

/** A print page: its label as printed and where it starts in the book. */
export interface EpubPrintPage {
  label: string;
  href: string;
}

/**
 * @example describeEpubPosition(location, pages); // { kind: "page", label: "87", total: "412" }
 */
export function describeEpubPosition(
  location: Pick<FoliateLocation, "pageItem" | "location">,
  printPages: readonly EpubPrintPage[],
): EpubPosition | null {
  if (printPages.length > 0 && location.pageItem) {
    return {
      kind: "page",
      label: location.pageItem.label,
      total: printPages[printPages.length - 1].label,
    };
  }
  if (!location.location) return null;
  return {
    kind: "location",
    // foliate-js counts locations from 0; readers count from 1.
    current: Math.min(location.location.current + 1, location.location.total),
    total: location.location.total,
  };
}

/**
 * @example formatEpubPosition({ kind: "location", current: 412, total: 1830 }); // "Location 412 of 1830"
 */
export function formatEpubPosition(position: EpubPosition): string {
  return position.kind === "page"
    ? `Page ${position.label} of ${position.total}`
    : `Location ${position.current} of ${position.total}`;
}

/** Where a typed page or location number leads: a print page or a fraction. */
export type EpubJumpTarget = { href: string } | { fraction: number };

/**
 * Resolves what the reader typed into the position field, or null when it
 * names no page or location in this book.
 *
 * @example resolveEpubJump("87", { kind: "page", … }, pages); // { href: "c4.xhtml#p87" }
 */
export function resolveEpubJump(
  input: string,
  position: EpubPosition,
  printPages: readonly EpubPrintPage[],
): EpubJumpTarget | null {
  const typed = input.trim();
  if (!typed) return null;
  if (position.kind === "page") {
    const page = printPages.find(
      (candidate) => candidate.label.toLowerCase() === typed.toLowerCase(),
    );
    return page ? { href: page.href } : null;
  }
  if (!/^\d+$/.test(typed)) return null;
  const location = Number(typed);
  if (location < 1 || location > position.total) return null;
  return { fraction: (location - 1) / position.total };
}

/**
 * How far through the book a location is, for when its CFI stops resolving.
 * Taken from where the visible text starts, not where it ends.
 *
 * @example progressOf(location); // 0.42
 */
export function progressOf(
  location: Pick<FoliateLocation, "location" | "fraction">,
): number {
  const counted = location.location;
  const progress =
    counted && counted.total > 0
      ? counted.current / counted.total
      : location.fraction;
  return Math.min(1, Math.max(0, progress));
}
