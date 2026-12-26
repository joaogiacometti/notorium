"use client";

import { ArrowLeftIcon, ListDashesIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/button";

/**
 * Opens and closes a reader's table of contents.
 *
 * @example <ContentsToggleButton contentsId="pdf-table-of-contents" open={open} onToggle={toggle} />
 */
export function ContentsToggleButton({
  contentsId,
  open,
  onToggle,
}: Readonly<{ contentsId: string; open: boolean; onToggle: () => void }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-10 sm:size-9"
      aria-label="Table of contents"
      title="Table of contents"
      aria-expanded={open}
      // Only while open: the contents treat presses on their controller as
      // their own toggle's, so they don't close and reopen at once.
      aria-controls={open ? contentsId : undefined}
      onClick={onToggle}
    >
      <ListDashesIcon aria-hidden />
    </Button>
  );
}

/**
 * Returns to where a jump (a link, a contents entry, a typed page) left
 * from; shown only while there is somewhere to return to.
 *
 * @example <ReaderBackButton canGoBack={canGoBack} onGoBack={goBack} />
 */
export function ReaderBackButton({
  canGoBack,
  onGoBack,
}: Readonly<{ canGoBack: boolean; onGoBack: () => void }>) {
  if (!canGoBack) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Back to previous location"
      className="size-10 sm:size-9"
      title="Back to previous location"
      onClick={onGoBack}
    >
      <ArrowLeftIcon aria-hidden weight="bold" className="size-4" />
    </Button>
  );
}
