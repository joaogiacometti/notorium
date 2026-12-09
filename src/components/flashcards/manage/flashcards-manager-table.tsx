"use client";

import { Archive, Clock, Flame } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { FlashcardsTableRowActions } from "@/components/flashcards/manage/flashcards-table-row-actions";
import { RowTriageSuggestion } from "@/components/flashcards/manage/triage-suggestion-cell";
import type { FlashcardTarget } from "@/components/flashcards/manage/use-flashcards-manager-controller";
import { DocumentInlinePreview } from "@/components/shared/document-inline-preview";
import { ManagerDataTable } from "@/components/shared/manager-data-table";
import type { ManagerColumnDef } from "@/components/shared/manager-table-features";
import { TableHeaderLabel } from "@/components/shared/table-header-label";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { PAGE_SIZE_OPTIONS } from "@/lib/pagination/page-size";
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
  onPageSizeChange: (pageSize: number) => void;
  onDeleteRequested: (flashcard: FlashcardTarget) => void;
  onResetRequested: (flashcard: FlashcardTarget) => void;
  onStudyLaterToggleRequested: (flashcard: FlashcardManageItem) => void;
  onArchiveToggleRequested: (flashcard: FlashcardManageItem) => void;
  onSelectedFlashcardIdsChange: (ids: string[]) => void;
  getRowHref: (flashcard: FlashcardManageItem) => string;
  /**
   * The rows are the current page's triage suggestions. Paging or a new page
   * size would leave the analyzed page, so both wait until they are cleared.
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

function getColumnClassName(columnId: string) {
  switch (columnId) {
    case "select":
      return "w-9 min-w-9";
    // max-w-0 lets the percentage widths win over content width, so long
    // text truncates instead of widening the table.
    case "front":
      return "w-full max-w-0 sm:w-[65%] lg:w-full";
    // Phones show the folder beneath the front instead.
    case "folderPath":
      return "max-sm:hidden w-[35%] max-w-0 lg:w-36 lg:max-w-36";
    case "lapseCount":
      return "w-12 min-w-12";
    case "actions":
      return "w-14 min-w-14";
    default:
      return "";
  }
}

function LapseCountMarker({ lapseCount }: Readonly<{ lapseCount: number }>) {
  const label =
    lapseCount === 1 ? "Forgotten 1 time" : `Forgotten ${lapseCount} times`;

  return (
    <span
      className="flex shrink-0 items-center justify-end gap-0.5 py-1 text-xs text-muted-foreground"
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
  return (
    <div className="min-w-0 py-1">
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
            "min-w-0 line-clamp-2 whitespace-normal break-words rounded-sm text-sm font-semibold leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            archived ? "text-muted-foreground" : "text-foreground/95",
          )}
        >
          <DocumentInlinePreview value={front} />
        </Link>
      </div>
      {folderPath ? (
        <p className="truncate text-xs text-muted-foreground sm:hidden">
          {folderPath}
        </p>
      ) : null}
      <RowTriageSuggestion cardId={id} />
    </div>
  );
}

// A triage suggestion adds a line under the front; the row's other cells
// stay level with the front's first line instead of centering, and the 16px
// checkbox drops to the middle of that line's 24px box. Duplicate block rows
// share a tint and a left accent, with no rule between them.
const triageRowClassName = cn(
  "[&:has([data-triage-suggestion])>td]:align-top [&:has([data-triage-suggestion])>td:first-child>*]:mt-2",
  "[&:has([data-triage-block])]:bg-muted/40 [&:has([data-triage-block])>td:first-child]:shadow-[inset_2px_0_0_var(--intent-info-fill)]",
  "[&:has([data-triage-block=inner])]:border-b-0",
);

const lapseCountColumn: ManagerColumnDef<FlashcardManageItem> = {
  id: "lapseCount",
  size: 48,
  header: () => <div className="w-12 min-w-12" />,
  cell: ({ row }) => <LapseCountMarker lapseCount={row.original.lapseCount} />,
};

function getFrontColumn(
  getRowHref: (flashcard: FlashcardManageItem) => string,
): ManagerColumnDef<FlashcardManageItem> {
  return {
    accessorKey: "front",
    size: 220,
    header: () => <TableHeaderLabel>Front</TableHeaderLabel>,
    cell: ({ row }) => (
      <FrontCell
        id={row.original.id}
        href={getRowHref(row.original)}
        front={row.original.front}
        folderPath={row.original.folderPath}
        archived={row.original.archivedAt !== null}
        studyLater={row.original.studyLaterAt !== null}
      />
    ),
  };
}

function getColumns(
  frontColumn: ManagerColumnDef<FlashcardManageItem>,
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
): ManagerColumnDef<FlashcardManageItem>[] {
  return [
    frontColumn,
    {
      accessorKey: "folderPath",
      size: 140,
      header: () => <TableHeaderLabel>Folder</TableHeaderLabel>,
      cell: ({ row }) => (
        <div
          className="truncate py-1 text-sm leading-6 text-muted-foreground"
          title={row.original.folderPath ?? undefined}
        >
          {row.original.folderPath}
        </div>
      ),
    },
    ...(showLapseCount ? [lapseCountColumn] : []),
    {
      id: "actions",
      size: 56,
      header: () => <div className="flex w-14 min-w-14 justify-start" />,
      cell: ({ row }) => (
        <div className="flex w-14 min-w-14 items-center justify-start pl-1">
          <FlashcardsTableRowActions
            onCopyRequested={() => onCopyRequested(row.original.id)}
            onMoveRequested={() =>
              onMoveRequested({
                id: row.original.id,
                front: row.original.front,
              })
            }
            onResetRequested={() =>
              onResetRequested({
                id: row.original.id,
                front: row.original.front,
              })
            }
            onDeleteRequested={() =>
              onDeleteRequested({
                id: row.original.id,
                front: row.original.front,
              })
            }
            onStudyLaterToggleRequested={() =>
              onStudyLaterToggleRequested(row.original)
            }
            studyLaterMarked={row.original.studyLaterAt !== null}
            onArchiveToggleRequested={() =>
              onArchiveToggleRequested(row.original)
            }
            archived={row.original.archivedAt !== null}
            hasSelection={hasSelection}
          />
        </div>
      ),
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
  onPageSizeChange,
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
  // Kept apart from the selection-dependent columns: a new cell function makes
  // TanStack remount every front cell, which would rerun KaTeX on each row
  // whenever the selection goes from none to some.
  const frontColumn = useMemo(() => getFrontColumn(getRowHref), [getRowHref]);
  const columns = useMemo(
    () =>
      getColumns(
        frontColumn,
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
      ),
    [
      frontColumn,
      hasSelection,
      showLapseCount,
      onCopyRequested,
      onDeleteRequested,
      onMoveRequested,
      onResetRequested,
      onStudyLaterToggleRequested,
      onArchiveToggleRequested,
    ],
  );

  return (
    <ManagerDataTable
      data={flashcards}
      columns={columns}
      pageIndex={pageIndex}
      pageCount={triaging ? 1 : pageCount}
      pageSize={pageSize}
      pageSizeOptions={PAGE_SIZE_OPTIONS}
      pageSizeLabel="Rows"
      isLoading={isLoading}
      loadingDelayMs={0}
      loadingMinimumVisibleMs={250}
      loadingSkeleton={
        <div className="h-full" data-testid="flashcards-manage-table-loading">
          <FlashcardsManagerTableSkeleton />
        </div>
      }
      onPageIndexChange={onPageIndexChange}
      onPageSizeChange={triaging ? undefined : onPageSizeChange}
      selectedRowIds={selectedFlashcardIds}
      onSelectedRowIdsChange={onSelectedFlashcardIdsChange}
      selectionAriaLabel="Select flashcard"
      summary={
        triaging
          ? `Suggestions for page ${pageIndex + 1} of ${pageCount}`
          : `${total} ${total === 1 ? "flashcard" : "flashcards"}`
      }
      pageLabel={(current, total) => `Page ${current} of ${total}`}
      prevLabel="Previous"
      nextLabel="Next"
      emptyLabel="No flashcards match your filters."
      getRowId={(row) => row.id}
      getRowClassName={() => triageRowClassName}
      getRowHref={getRowHref}
      tableClassName="w-full"
      getColumnClassName={getColumnClassName}
      scrollAreaClassName="min-w-0 overflow-x-auto overflow-y-auto"
      wrapperClassName="min-w-0"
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
      headerClassName="py-3"
      // Phones hide the folder column, as the table does.
      columnsClassName="grid-cols-[2.25rem_minmax(0,1fr)_3.5rem] sm:grid-cols-[2.25rem_minmax(0,1.85fr)_minmax(0,1fr)_3.5rem]"
      headers={[
        {
          content: (
            <div className="h-4 w-4 rounded-sm self-center justify-self-center bg-muted" />
          ),
        },
        { className: "h-4 w-16" },
        { className: "h-4 w-20 max-sm:hidden" },
        { content: <div /> },
      ]}
      rows={[
        [
          {
            className: "h-4 w-4 rounded-sm self-center justify-self-center",
          },
          {
            className: "h-6 w-full",
          },
          { className: "h-6 w-full max-sm:hidden" },
          {
            className: "h-8 w-8 self-center justify-self-start ml-1",
          },
        ],
      ]}
      rowClassName="py-2.5"
      rowCount={3}
      footer={[
        // Count and page label, the "Rows" size select (not on phones),
        // then the previous/next arrows.
        { className: "mr-auto h-4 w-40" },
        { className: "h-8 w-28 max-sm:hidden" },
        { className: "size-8" },
        { className: "size-8" },
      ]}
      footerClassName="mt-auto"
    />
  );
}
