"use client";

import { ArchiveIcon, ClockIcon, FlameIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { FlashcardsTableRowActions } from "@/components/flashcards/manage/flashcards-table-row-actions";
import { useTriageRows } from "@/components/flashcards/manage/triage-suggestion-cell";
import type { FlashcardTarget } from "@/components/flashcards/manage/use-flashcards-manager-controller";
import { DocumentInlinePreview } from "@/components/shared/document-inline-preview";
import {
  type ManagerColumn,
  ManagerDataTable,
} from "@/components/shared/manager-data-table";
import { Noto } from "@/components/shared/noto";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import { Button } from "@/components/ui/button";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { formatFolderPath } from "@/features/folders/paths";
import type { RichTextDocument } from "@/lib/editor/document";
import { cn } from "@/lib/utils";

interface FlashcardsManagerTableProps {
  flashcards: FlashcardManageItem[];
  total: number;
  selectedFlashcardIds: string[];
  pageIndex: number;
  listHref?: string;
  pageSize: number;
  isLoading: boolean;
  /** Shows each row's lapse count, which orders the struggling filter. */
  showLapseCount: boolean;
  filtered: boolean;
  onEmptyAction: () => void;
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
      <FlameIcon aria-hidden className="size-4" />
      {lapseCount}
    </span>
  );
}

const markerClassName = "size-4.5 shrink-0 text-muted-foreground";

// Marked cards lead with their mark's icon. A card is at most one of the two:
// archiving clears study later. Archived cards also read as set aside (muted).
// Phones, which hide the folder column, show the folder beneath the front.
function FrontCell({
  href,
  front,
  folderPath,
  archived,
  studyLater,
}: Readonly<{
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
          <ArchiveIcon
            className={markerClassName}
            role="img"
            aria-label="Archived"
          />
        ) : null}
        {studyLater && !archived ? (
          <ClockIcon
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
    </div>
  );
}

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
  filtered,
  onEmptyAction,
  flashcards,
  total,
  selectedFlashcardIds,
  pageIndex,
  listHref,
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
  const triageRow = useTriageRows();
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
      listHref={listHref}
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
      emptyLabel={
        filtered ? (
          <div className="space-y-3">
            <p>No flashcards match your filters.</p>
            <Button variant="outline" onClick={onEmptyAction}>
              Clear search and filters
            </Button>
          </div>
        ) : (
          <div className="max-w-xs py-6">
            <Noto className="mx-auto mb-3 w-40" />
            <h2 className="mb-1 text-lg font-bold text-foreground">
              What would you like to remember?
            </h2>
            <p>
              Create a flashcard with one question on the front and a short
              answer on the back.
            </p>
            <Button className="mt-4" onClick={onEmptyAction}>
              Create a card
            </Button>
          </div>
        )
      }
      getRowId={(row) => row.id}
      getRowClassName={(row) => triageRow.className(row.id)}
      getRowDetail={(row) => triageRow.detail(row.id)}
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
      // Matches the hidden checkbox spacer, front, desktop folder, and actions
      // column; the actions cell holds the row menu's height.
      columnsClassName="grid-cols-[2.25rem_minmax(0,1fr)_2.75rem] sm:grid-cols-[2.25rem_minmax(0,1fr)_10rem_2.75rem]"
      rows={[
        [
          { content: <div /> },
          { className: "h-4 w-3/4" },
          { className: "h-3.5 w-24 justify-self-end max-sm:hidden" },
          { content: <div className="h-7" /> },
        ],
      ]}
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
