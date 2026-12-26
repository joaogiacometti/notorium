"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useRef,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  getSelectionRangeIds,
  setRowsSelected,
  shouldIgnoreRowClick,
} from "@/components/shared/manager-data-table-helpers";
import { useManagerTableScroll } from "@/components/shared/manager-table-scroll";
import { ROW_SELECT_TRIGGER_CLASS } from "@/components/shared/row-action-visibility";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination/page-size";
import { useSmoothedLoadingState } from "@/lib/react/use-smoothed-loading-state";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";
import { cn } from "@/lib/utils";

export interface ManagerColumn<TRow> {
  id: string;
  cell: (row: TRow) => ReactNode;
  /** Width and visibility classes for this column's cells. */
  className?: string;
}

interface ManagerDataTableProps<TRow> {
  data: TRow[];
  columns: readonly ManagerColumn<TRow>[];
  emptyLabel: ReactNode;
  getRowId: (row: TRow) => string;
  /** Classes for a row together with its detail line. */
  getRowClassName?: (row: TRow) => string;
  /**
   * A line under the row, across every column, or null for none: for what
   * belongs to the row but needs its full width, like a suggestion with its
   * own actions. The row and its line hover, select, and divide as one.
   */
  getRowDetail?: (row: TRow) => ReactNode | null;
  /**
   * Makes a click anywhere on the row open this URL. It is a mouse shortcut
   * only: a cell must also render a real link to it for keyboard, screen
   * reader, and context-menu users.
   */
  getRowHref?: (row: TRow) => string;
  onPageIndexChange: (pageIndex: number) => void;
  pageIndex: number;
  listHref?: string;
  /** Leads the footer's page label, e.g. the matching row count. */
  summary?: string;
  isLoading?: boolean;
  loadingDelayMs?: number;
  loadingSkeleton?: ReactNode;
  onSelectedRowIdsChange?: (rowIds: string[]) => void;
  pageCount?: number;
  pageSize?: number;
  selectedRowIds?: string[];
  selectionAriaLabel?: string;
  selectionColumnClassName?: string;
}

const LOADING_MINIMUM_VISIBLE_MS = 250;

function subscribeToNothing() {
  return () => {};
}

function RowSelectionCheckbox({
  checked,
  onToggle,
  ariaLabel,
}: Readonly<{
  checked: boolean;
  onToggle: (checked: boolean, shiftKey: boolean) => void;
  ariaLabel: string;
}>) {
  const shiftKeyRef = useRef(false);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <Checkbox
        checked={checked}
        onClick={(event) => {
          event.stopPropagation();
          shiftKeyRef.current = event.shiftKey;
        }}
        onCheckedChange={(nextChecked) => {
          const shiftKey = shiftKeyRef.current;
          shiftKeyRef.current = false;
          onToggle(Boolean(nextChecked), shiftKey);
        }}
        aria-label={ariaLabel}
        className={cn(
          ROW_SELECT_TRIGGER_CLASS,
          "pointer-events-none border-muted-foreground/70 data-[state=checked]:border-primary",
        )}
      />
    </div>
  );
}

export function ManagerDataTable<TRow>({
  data,
  columns,
  emptyLabel,
  getRowId,
  getRowClassName,
  getRowHref,
  getRowDetail,
  onPageIndexChange,
  pageIndex,
  listHref,
  summary,
  isLoading = false,
  loadingDelayMs = 150,
  loadingSkeleton,
  onSelectedRowIdsChange,
  pageCount,
  pageSize = DEFAULT_PAGE_SIZE,
  selectedRowIds,
  selectionAriaLabel = "Select row",
  selectionColumnClassName,
}: Readonly<ManagerDataTableProps<TRow>>) {
  const router = useRouter();
  const [, startNavTransition] = useTransition();
  const lastToggledRowIdRef = useRef<string | null>(null);
  const showLoadingSkeleton = useSmoothedLoadingState(isLoading, {
    delayMs: loadingDelayMs,
    minimumVisibleMs: LOADING_MINIMUM_VISIBLE_MS,
  });

  const scrollRef = useManagerTableScroll(
    listHref,
    showLoadingSkeleton && Boolean(loadingSkeleton),
  );
  const safePageSize = Math.max(1, pageSize);
  const isManualPagination = typeof pageCount === "number";
  const visibleRows = isManualPagination
    ? data
    : data.slice(pageIndex * safePageSize, (pageIndex + 1) * safePageSize);
  const totalPageCount = isManualPagination
    ? Math.max(pageCount, 1)
    : Math.max(Math.ceil(data.length / safePageSize), 1);

  // One page needs no page label or arrows.
  const hasPages = totalPageCount > 1;
  // The server can show the page count before the controls can handle clicks.
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const canPreviousPage = hydrated && pageIndex > 0;
  const canNextPage = hydrated && pageIndex + 1 < totalPageCount;
  const isEmpty = visibleRows.length === 0;
  const hasSelection = Boolean(onSelectedRowIdsChange);
  const selectedIds = selectedRowIds ?? [];
  const hasActiveSelection = selectedIds.length > 0;
  const selectedIdSet = new Set(selectedIds);
  const visibleRowIds = visibleRows.map(getRowId);

  useEscapeLayer({
    enabled: hasSelection && hasActiveSelection,
    tier: "selection",
    ignoreEditable: true,
    onEscape: () => onSelectedRowIdsChange?.([]),
  });

  // Clicks on the row's own link (or other controls) are left to the browser;
  // the rest of the row mirrors that link: Ctrl/Cmd and middle-click open a
  // new tab.
  function openRow(
    event: ReactMouseEvent<HTMLTableRowElement>,
    row: TRow,
    inNewTab: boolean,
  ) {
    if (!getRowHref || shouldIgnoreRowClick(event.target, event.currentTarget))
      return;
    event.preventDefault();
    const href = getRowHref(row);
    if (inNewTab) window.open(href, "_blank", "noopener");
    else startNavTransition(() => router.push(href));
  }

  function updateSelection(rowIds: readonly string[], checked: boolean) {
    onSelectedRowIdsChange?.(setRowsSelected(selectedIds, rowIds, checked));
  }

  function handleRowToggle(rowId: string, checked: boolean, shiftKey: boolean) {
    const targetIds =
      shiftKey && hasActiveSelection
        ? getSelectionRangeIds(
            visibleRowIds,
            lastToggledRowIdRef.current,
            rowId,
          )
        : [rowId];
    lastToggledRowIdRef.current = rowId;
    updateSelection(targetIds, checked);
  }

  return (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
      aria-busy={isLoading}
      data-has-selection={hasActiveSelection ? "true" : undefined}
    >
      {showLoadingSkeleton && loadingSkeleton ? (
        loadingSkeleton
      ) : (
        <>
          <div
            ref={scrollRef}
            className="relative min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto border-t border-border/70"
          >
            <Table className={cn(isEmpty ? "h-full" : null)}>
              {isEmpty ? (
                <TableBody className="h-full">
                  <TableRow className="h-full hover:bg-transparent">
                    <TableCell
                      colSpan={columns.length + (hasSelection ? 1 : 0)}
                      className="h-full p-0"
                    >
                      <div className="flex min-h-36 h-full items-center justify-center px-6 text-center text-sm whitespace-normal text-muted-foreground">
                        {emptyLabel}
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              ) : (
                visibleRows.map((row, rowIndex) => {
                  const rowId = visibleRowIds[rowIndex];
                  const isSelected = selectedIdSet.has(rowId);
                  const detail = getRowDetail?.(row) ?? null;

                  // Each row is its own body, so a detail line under it
                  // shares its hover, selection, and divider.
                  return (
                    <TableBody
                      key={rowId}
                      className={cn(
                        "group border-b border-border/60 transition-colors duration-150 hover:bg-muted/50 [&>tr]:border-0 [&>tr]:hover:bg-transparent",
                        getRowHref ? "focus-within:bg-muted/50" : null,
                        getRowClassName?.(row),
                        // Last, so a consumer's tint never hides it.
                        isSelected ? "bg-muted" : null,
                      )}
                      data-selected={isSelected ? "true" : undefined}
                    >
                      <TableRow
                        className={getRowHref ? "cursor-pointer" : undefined}
                        onClick={
                          getRowHref
                            ? (event) =>
                                openRow(
                                  event,
                                  row,
                                  event.ctrlKey || event.metaKey,
                                )
                            : undefined
                        }
                        onAuxClick={
                          getRowHref
                            ? (event) => {
                                if (event.button === 1)
                                  openRow(event, row, true);
                              }
                            : undefined
                        }
                      >
                        {hasSelection ? (
                          <TableCell
                            className={cn(
                              "py-2 pr-1.5 pl-1 align-middle",
                              selectionColumnClassName,
                            )}
                            data-no-row-click
                            onMouseDown={(event) => {
                              if (event.shiftKey) event.preventDefault();
                            }}
                            onClick={(event) =>
                              handleRowToggle(
                                rowId,
                                !isSelected,
                                event.shiftKey,
                              )
                            }
                          >
                            <RowSelectionCheckbox
                              checked={isSelected}
                              onToggle={(checked, shiftKey) =>
                                handleRowToggle(rowId, checked, shiftKey)
                              }
                              ariaLabel={selectionAriaLabel}
                            />
                          </TableCell>
                        ) : null}
                        {columns.map((column) => (
                          <TableCell
                            key={column.id}
                            className={cn(
                              "px-2 py-2 align-middle",
                              column.className,
                            )}
                          >
                            {column.cell(row)}
                          </TableCell>
                        ))}
                      </TableRow>
                      {detail ? (
                        <TableRow data-row-detail>
                          {hasSelection ? <TableCell className="p-0" /> : null}
                          <TableCell
                            colSpan={columns.length}
                            className="px-2 pt-0 pb-2"
                          >
                            {detail}
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  );
                })
              )}
            </Table>
          </div>
          <div className="flex min-h-10 items-center justify-between gap-2 border-t border-border/70 px-1 pt-2">
            {/* Announces the new count when search or filters change it. */}
            <p
              role="status"
              className="min-w-0 truncate text-xs text-muted-foreground tabular-nums"
            >
              {[
                summary,
                hasPages ? `Page ${pageIndex + 1} of ${totalPageCount}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {hasPages ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onPageIndexChange(pageIndex - 1)}
                  disabled={isLoading || !canPreviousPage}
                  aria-label="Previous"
                >
                  <CaretLeftIcon aria-hidden weight="bold" className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onPageIndexChange(pageIndex + 1)}
                  disabled={isLoading || !canNextPage}
                  aria-label="Next"
                >
                  <CaretRightIcon
                    aria-hidden
                    weight="bold"
                    className="size-4"
                  />
                </Button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
