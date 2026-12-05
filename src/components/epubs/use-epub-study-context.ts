"use client";

import { buildEpubContext } from "@/components/assistant/study-context-content";
import { useStudyContext } from "@/components/assistant/use-study-context";
import { normalizeBookText } from "@/components/epubs/use-epub-selection";

interface UseEpubStudyContextOptions {
  book: { id: string; title: string };
  folderPath: string;
  location: FoliateLocation | null;
  /** The reader's selection in the book, kept while the chat has focus. */
  keptSelection: string | null;
  clearSelection: () => void;
}

/**
 * Offer the assistant the reader's selection in the book, else the text on
 * screen, named by the chapter it comes from.
 * @example useEpubStudyContext({ book, folderPath, location, keptSelection, clearSelection });
 */
export function useEpubStudyContext({
  book,
  folderPath,
  location,
  keptSelection,
  clearSelection,
}: UseEpubStudyContextOptions): void {
  const chapter = location?.tocItem?.label?.trim() || undefined;
  const viewText = location?.range
    ? normalizeBookText(location.range.toString())
    : "";
  const source = keptSelection
    ? { chapter, scope: "selection" as const, text: keptSelection }
    : viewText
      ? { chapter, scope: "view" as const, text: viewText }
      : null;
  useStudyContext(
    source ? buildEpubContext(book, folderPath, source) : null,
    clearSelection,
  );
}
