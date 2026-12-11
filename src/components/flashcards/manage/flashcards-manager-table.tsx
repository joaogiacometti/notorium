"use client";

import { Archive, Clock, Flame } from "lucide-react";
import Link from "next/link";
import { FlashcardsTableRowActions } from "@/components/flashcards/manage/flashcards-table-row-actions";
import { RowTriageSuggestion } from "@/components/flashcards/manage/triage-suggestion-cell";
import type { FlashcardTarget } from "@/components/flashcards/manage/use-flashcards-manager-controller";
import { DocumentInlinePreview } from "@/components/shared/document-inline-preview";
import {
  type ManagerColumn,
  ManagerDataTable,
} from "@/components/shared/manager-data-table";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { formatFolderPath } from "@/features/folders/paths";
import type { RichTextDocument } from "@/lib/editor/document";
import { cn } from "@/lib/utils";

interface FlashcardsManagerTableProps {
  flashcards: FlashcardManageItem[];
  total: number;
  selectedFlashcardIds: string[];
  pageIndex: number;
  pageSize: number;
  isLoading: boolean;
  /** Shows each row's lapse count, which orders the struggling filter. */
  showLapseCount: boolean;
  onCopyRequested: (flashcardId: string) => void;
  onMoveRequested: (flashcard: FlashcardTarget) => void;
  onPageIndexChange: (pageIndex: number) => void;
  onDeleteRequested: (flashcard: FlashcardTarget) => void;
  onResetRequested: (flashcard: FlashcardTarget) => void;
  onStudyLaterToggleRequested: (flashcard: FlashcardManageItem) => void;
  onArchiveToggleRequested: (flashcard: FlashcardManageItem) => void;
  onSelectedFlashcardIdsChange: (ids: string[]) => void;
  getRowHref: (flashcard: FlashcardManageItem) => string;
  /**
   * The rows are the current page's triage suggestions. Paging would leave
   * the analyzed page, so pagination waits until they are cleared.
   */
  triaging?: boolean;
}

interface FlashcardRowActionHandlers {
  onCopyRequested: (flashcardId: string) => void;
  onMoveRequested: (flashcard: FlashcardTarget) => void;
  onDeleteRequested: (flashcard: FlashcardTarget) => void;
  onResetRequested: (flashcard: FlashcardTarget) => void;
  onStudyLaterToggleRequested: (flashcard: FlashcardManageItem) => void;
  onArchiveToggleRequested: (flashcard: FlashcardManageItem) => void;
}

function LapseCountMarker({ lapseCount }: Readonly<{ lapseCount: number }>) {
  const label =
    lapseCount === 1 ? "Forgotten 1 time" : `Forgotten ${lapseCount} times`;

  return (
    <span
      className="flex shrink-0 items-center justify-end gap-0.5 text-xs text-muted-foreground tabular-nums"
      role="img"
      aria-label={label}
      title={label}
    >
      <Flame className="size-3.5" />
      {lapseCount}
    </span>
  );
}

const markerClassName = "size-3.5 shrink-0 text-muted-foreground";

// Marked cards lead with their mark's icon. A card is at most one of the two:
// archiving clears study later. Archived cards also read as set aside (muted).
// Phones, which hide the folder column, show the folder beneath the front.
function FrontCell({
  id,
  href,
  front,
  folderPath,
  archived,
  studyLater,
}: Readonly<{
  id: string;
  href: string;
  front: RichTextDocument;
  folderPath: string;
  archived: boolean;
  studyLater: boolean;
}>) {
  const formattedFolderPath = folderPath ? formatFolderPath(folderPath) : "";

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-1.5">
        {archived ? (
          <Archive
            className={markerClassName}
            role="img"
            aria-label="Archived"
          />
        ) : null}
        {studyLater && !archived ? (
          <Clock
            className={markerClassName}
            role="img"
            aria-label="Study later"
          />
        ) : null}
        {/* The row's real link: keyboard, screen reader, and context-menu users
          open the card here; the row click is only a mouse shortcut. Not
          prefetched, as a full page of rows would fetch every card. */}
        <Link
          href={href}
          prefetch={false}
          className={cn(
            "min-w-0 line-clamp-2 whitespace-normal break-words rounded-sm text-sm font-normal leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            archived ? "text-muted-foreground" : "text-foreground/95",
          )}
        >
          <DocumentInlinePreview value={front} />
        </Link>
      </div>
      {formattedFolderPath ? (
        <p className="mt-0.5 truncate text-xs text-muted-foreground sm:hidden">
          {formattedFolderPath}
        </p>
      ) : null}
      <RowTriageSuggestion cardId={id} />
    </div>
  );
}

// A triage suggestion adds a line under the front; the row's other cells
// stay level with the front's first line instead of centering, and the 16px
// checkbox drops to the middle of that line's 20px box. Duplicate block rows
// share a tint and a left accent, with no rule between them.
const triageRowClassName = cn(
  "[&:has([data-triage-suggestion])>td]:align-top [&:has([data-triage-suggestion])>td:first-child>*]:mt-0.5",
  "[&:has([data-triage-block])]:bg-muted/40 [&:has([data-triage-block])>td:first-child]:shadow-[inset_2px_0_0_var(--intent-info-fill)]",
  "[&:has([data-triage-block=inner])]:border-b-0",
);

const lapseCountColumn: ManagerColumn<FlashcardManageItem> = {
  id: "lapseCount",
  className: "w-12 min-w-12",
  cell: (flashcard) => <LapseCountMarker lapseCount={flashcard.lapseCount} />,
};

function getColumns(
  getRowHref: (flashcard: FlashcardManageItem) => string,
  {
    onCopyRequested,
    onMoveRequested,
    onDeleteRequested,
    onResetRequested,
    onStudyLaterToggleRequested,
    onArchiveToggleRequested,
  }: FlashcardRowActionHandlers,
  hasSelection: boolean,
  showLapseCount: boolean,
): ManagerColumn<FlashcardManageItem>[] {
  return [
    {
      id: "front",
      // max-w-0 lets the widths win over content width, so long text wraps
      // or truncates instead of widening the table.
      className: "w-full max-w-0 sm:w-[64%] lg:w-auto",
      cell: (flashcard) => (
        <FrontCell
          id={flashcard.id}
          href={getRowHref(flashcard)}
          front={flashcard.front}
          folderPath={flashcard.folderPath}
          archived={flashcard.archivedAt !== null}
          studyLater={flashcard.studyLaterAt !== null}
        />
      ),
    },
    {
      id: "folderPath",
      // Phones show the folder beneath the front instead.
      className: "max-sm:hidden w-[36%] max-w-0 lg:w-56 lg:max-w-56",
      cell: (flashcard) => {
        const formattedPath = formatFolderPath(flashcard.folderPath);
        return (
          <div
            className="truncate text-right text-xs text-muted-foreground"
            title={formattedPath || undefined}
          >
            {formattedPath}
          </div>
        );
      },
    },
    ...(showLapseCount ? [lapseCountColumn] : []),
    {
      id: "actions",
      className: "w-11 min-w-11 pr-3 pl-0",
      cell: (flashcard) => {
        const target = { id: flashcard.id, front: flashcard.front };
        return (
          <div className="flex w-8 items-center justify-end">
            <FlashcardsTableRowActions
              onCopyRequested={() => onCopyRequested(flashcard.id)}
              onMoveRequested={() => onMoveRequested(target)}
              onResetRequested={() => onResetRequested(target)}
              onDeleteRequested={() => onDeleteRequested(target)}
              onStudyLaterToggleRequested={() =>
                onStudyLaterToggleRequested(flashcard)
              }
              studyLaterMarked={flashcard.studyLaterAt !== null}
              onArchiveToggleRequested={() =>
                onArchiveToggleRequested(flashcard)
              }
              archived={flashcard.archivedAt !== null}
              hasSelection={hasSelection}
            />
          </div>
        );
      },
    },
  ];
}

export function FlashcardsManagerTable({
  flashcards,
  total,
  selectedFlashcardIds,
  pageIndex,
  pageSize,
  isLoading,
  showLapseCount,
  onCopyRequested,
  onMoveRequested,
  onPageIndexChange,
  onDeleteRequested,
  onResetRequested,
  onStudyLaterToggleRequested,
  onArchiveToggleRequested,
  onSelectedFlashcardIdsChange,
  getRowHref,
  triaging = false,
}: Readonly<FlashcardsManagerTableProps>) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const hasSelection = selectedFlashcardIds.length > 0;
  const columns = getColumns(
    getRowHref,
    {
      onCopyRequested,
      onMoveRequested,
      onDeleteRequested,
      onResetRequested,
      onStudyLaterToggleRequested,
      onArchiveToggleRequested,
    },
    hasSelection,
    showLapseCount,
  );

  return (
    <ManagerDataTable
      data={flashcards}
      columns={columns}
      pageIndex={pageIndex}
      pageCount={triaging ? 1 : pageCount}
      pageSize={pageSize}
      isLoading={isLoading}
      loadingDelayMs={0}
      loadingSkeleton={
        <div className="h-full" data-testid="flashcards-manage-table-loading">
          <FlashcardsManagerTableSkeleton />
        </div>
      }
      onPageIndexChange={onPageIndexChange}
      selectedRowIds={selectedFlashcardIds}
      onSelectedRowIdsChange={onSelectedFlashcardIdsChange}
      selectionAriaLabel="Select flashcard"
      selectionColumnClassName="w-9 min-w-9"
      summary={
        triaging
          ? `Suggestions for page ${pageIndex + 1} of ${pageCount}`
          : `${total} ${total === 1 ? "flashcard" : "flashcards"}`
      }
      emptyLabel="No flashcards match your filters."
      getRowId={(row) => row.id}
      getRowClassName={() => triageRowClassName}
      getRowHref={getRowHref}
    />
  );
}

interface FlashcardsManagerTableSkeletonProps {
  className?: string;
}

export function FlashcardsManagerTableSkeleton({
  className,
}: Readonly<FlashcardsManagerTableSkeletonProps>) {
  return (
    <TableSkeleton
      className={cn("flex h-full flex-col", className)}
      // Matches the hidden checkbox spacer, front, desktop folder, and actions column.
      columnsClassName="grid-cols-[2.25rem_minmax(0,1fr)_2.75rem] sm:grid-cols-[2.25rem_minmax(0,1fr)_10rem_2.75rem]"
      rows={[
        [
          { content: <div /> },
          { className: "h-4 w-3/4" },
          { className: "h-3.5 w-24 justify-self-end max-sm:hidden" },
          { content: <div /> },
        ],
      ]}
      rowClassName="py-2.5"
      rowCount={8}
      footer={[
        { className: "mr-auto h-3.5 w-36" },
        { className: "size-8" },
        { className: "size-8" },
      ]}
      footerClassName="mt-auto"
    />
  );
}
