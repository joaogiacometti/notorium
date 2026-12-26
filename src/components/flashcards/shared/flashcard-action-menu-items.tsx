"use client";

import {
  ArchiveIcon,
  ArrowBendUpRightIcon,
  ArrowCounterClockwiseIcon,
  BoxArrowUpIcon,
  CopyIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { StudyLaterMenuItem } from "@/components/flashcards/shared/study-later-menu-item";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

interface FlashcardActionMenuItemsProps {
  /** Omit where the card is already being edited in place. */
  onEdit?: () => void;
  onCopy: () => void;
  /** Omit where moving would leave the current surface (review sessions). */
  onMove?: () => void;
  studyLaterMarked: boolean;
  onToggleStudyLater: () => void;
  /** Archived cards are out of review, so they offer no Study later mark. */
  archived?: boolean;
  onToggleArchived: () => void;
  onReset: () => void;
  onDelete: () => void;
}

/**
 * The one flashcard action list for the manage table, detail page, and review
 * session, so every surface offers the same actions in the same order:
 * editing actions, then scheduling, then the destructive action on its own.
 *
 * @example
 * <DropdownMenuContent align="end">
 *   <FlashcardActionMenuItems onCopy={copy} studyLaterMarked={false} ... />
 * </DropdownMenuContent>
 */
export function FlashcardActionMenuItems({
  onEdit,
  onCopy,
  onMove,
  studyLaterMarked,
  onToggleStudyLater,
  archived = false,
  onToggleArchived,
  onReset,
  onDelete,
}: Readonly<FlashcardActionMenuItemsProps>) {
  return (
    <>
      {onEdit ? (
        <DropdownMenuItem onClick={onEdit}>
          <CONCEPT_ICONS.edit aria-hidden />
          Edit
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onClick={onCopy}>
        <CopyIcon aria-hidden />
        Copy
      </DropdownMenuItem>
      {onMove ? (
        <DropdownMenuItem onClick={onMove}>
          <ArrowBendUpRightIcon aria-hidden />
          Move
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      {archived ? null : (
        <StudyLaterMenuItem
          marked={studyLaterMarked}
          onSelect={onToggleStudyLater}
        />
      )}
      <DropdownMenuItem onClick={onToggleArchived}>
        {archived ? (
          <BoxArrowUpIcon aria-hidden />
        ) : (
          <ArchiveIcon aria-hidden />
        )}
        {archived ? "Unarchive" : "Archive"}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onReset}>
        <ArrowCounterClockwiseIcon aria-hidden />
        Reset
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onClick={onDelete}>
        <TrashIcon aria-hidden />
        Delete
      </DropdownMenuItem>
    </>
  );
}
