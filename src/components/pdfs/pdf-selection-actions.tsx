"use client";

import type { RefObject } from "react";
import { useSettledPdfSelection } from "@/components/pdfs/use-settled-pdf-selection";
import { SelectionActionBar } from "@/components/reader/selection-action-bar";

/**
 * Offers the selection actions for text selected in the PDF pages.
 *
 * @example
 * <PdfSelectionActions pagesRef={contentRef} />
 */
export function PdfSelectionActions({
  pagesRef,
}: {
  pagesRef: RefObject<HTMLElement | null>;
}) {
  const { selection, dismiss } = useSettledPdfSelection(pagesRef);
  if (!selection) return null;
  return (
    <SelectionActionBar
      key={JSON.stringify([selection.text, selection.context])}
      selection={selection}
      onDismiss={dismiss}
    />
  );
}
