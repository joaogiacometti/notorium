"use client";

import {
  flexRender,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  useTable,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useTransition,
} from "react";
import {
  getSelectColumn,
  readSelectAllCheckedState,
  SelectAllCheckbox,
  shouldIgnoreRowClick,
} from "@/components/shared/manager-data-table-helpers";
import {
  type ManagerColumnDef,
  type ManagerTableRow,
  managerTableFeatures,
} from "@/components/shared/manager-table-features";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useSmoothedLoadingState } from "@/lib/react/use-smoothed-loading-state";
import { cn } from "@/lib/utils";

interface ManagerDataTableProps<TRow extends RowData> {
  data: TRow[];
  columns: ManagerColumnDef<TRow>[];
  emptyLabel: string;
  getRowId: (row: TRow) => string;
  getRowClassName?: (row: TRow) => string;
  nextLabel: string;
  /**
   * Makes a click anywhere on the row open this URL. It is a mouse shortcut
   * only: a cell must also render a real link to it for keyboard, screen
   * reader, and context-menu users.
   */
  getRowHref?: (row: TRow) => string;
  onPageIndexChange: (pageIndex: number) => void;
  pageIndex: number;
  pageLabel: (current: number, total: number) => string;
  prevLabel: string;
  footerClassName?: string;
  /** Leads the footer's page label, e.g. the matching row count. */
  summary?: string;
  /** Width and visibility classes for a column's header and body cells. */
  getColumnClassName?: (columnId: string) => string;
  isLoading?: boolean;
  loadingDelayMs?: number;
  loadingMinimumVisibleMs?: number;
  loadingSkeleton?: ReactNode;
  onSelectedRowIdsChange?: (rowIds: string[]) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageCount?: number;
  pageSize?: number;
  pageSizeLabel?: string;
  pageSizeOptions?: readonly number[];
  selectedRowIds?: string[];
  selectionAriaLabel?: string;
  selectionColumnClassName?: string;
  scrollAreaClassName?: string;
  showColumnWidths?: boolean;
  tableClassName?: string;
  wrapperClassName?: string;
}

export function ManagerDataTable<TRow extends RowData>({
  data,
  columns,
  emptyLabel,
  getRowId,
  getRowClassName,
  nextLabel,
  getRowHref,
  onPageIndexChange,
  onPageSizeChange,
  pageIndex,
  pageLabel,
  prevLabel,
  footerClassName,
  summary,
  getColumnClassName,
  isLoading = false,
  loadingDelayMs = 150,
  loadingMinimumVisibleMs = 250,
  loadingSkeleton,
  onSelectedRowIdsChange,
  pageCount,
  pageSize = 25,
  pageSizeLabel = "Rows per page",
  pageSizeOptions,
  selectedRowIds,
  selectionAriaLabel = "Select row",
  selectionColumnClassName,
  scrollAreaClassName,
  showColumnWidths = false,
  tableClassName,
  wrapperClassName,
}: Readonly<ManagerDataTableProps<TRow>>) {
  const router = useRouter();
  const [, startNavTransition] = useTransition();
  const showLoadingSkeleton = useSmoothedLoadingState(isLoading, {
    delayMs: loadingDelayMs,
    minimumVisibleMs: loadingMinimumVisibleMs,
  });
  const pagination: PaginationState = {
    pageIndex,
    pageSize,
  };
  const rowSelection = Object.fromEntries(
    (selectedRowIds ?? []).map((rowId) => [rowId, true]),
  ) as RowSelectionState;

  const table = useTable({
    features: managerTableFeatures,
    data,
    columns: onSelectedRowIdsChange
      ? [getSelectColumn<TRow>(selectionAriaLabel), ...columns]
      : columns,
    onPaginationChange: (updater) => {
      const nextPagination =
        typeof updater === "function" ? updater(pagination) : updater;
      onPageIndexChange(nextPagination.pageIndex);
    },
    enableRowSelection: Boolean(onSelectedRowIdsChange),
    getRowId,
    onRowSelectionChange: (updater) => {
      if (!onSelectedRowIdsChange) {
        return;
      }

      const nextSelection =
        typeof updater === "function" ? updater(rowSelection) : updater;
      const nextRowIds = Object.entries(nextSelection)
        .filter(([, selected]) => selected)
        .map(([rowId]) => rowId);

      onSelectedRowIdsChange(nextRowIds);
    },
    state: {
      pagination,
      rowSelection,
    },
    manualPagination: typeof pageCount === "number",
    pageCount,
  });

  const totalPageCount = Math.max(table.getPageCount(), 1);
  // One page needs no page label or arrows.
  const hasPages = totalPageCount > 1;
  // Read here, not inside the header checkbox: this component re-renders on
  // every table state and data change, the only place both are visible.
  const selectAllChecked = readSelectAllCheckedState(table);
  const shouldRenderLoadingSkeleton = Boolean(
    showLoadingSkeleton && loadingSkeleton,
  );
  const isEmpty = table.getRowModel().rows.length === 0;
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

  function handleSelectAllClick() {
    table.toggleAllPageRowsSelected(!table.getIsAllPageRowsSelected());
  }

  function handleSelectRowClick(row: ManagerTableRow<TRow>) {
    row.toggleSelected(!row.getIsSelected());
  }

  const showPageSizeSelect = Boolean(
    onPageSizeChange && pageSizeOptions && pageSizeOptions.length > 0,
  );

  return (
    <div
      className={cn(
        "flex h-full min-h-0 min-w-0 flex-1 flex-col",
        wrapperClassName,
      )}
      aria-busy={isLoading}
    >
      {shouldRenderLoadingSkeleton ? (
        loadingSkeleton
      ) : (
        <>
          <div
            className={cn(
              "relative min-h-0 flex-1 overflow-y-auto",
              scrollAreaClassName,
            )}
          >
            <Table className={cn(isEmpty ? "h-full" : null, tableClassName)}>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow
                    key={headerGroup.id}
                    className="border-b bg-muted/50 hover:bg-muted/50"
                  >
                    {headerGroup.headers.map((header) => (
                      <TableHead
                        key={header.id}
                        className={cn(
                          "sticky top-0 z-raised h-12 border-b bg-muted/50",
                          header.column.id === "select"
                            ? ["px-2", selectionColumnClassName]
                            : "px-3",
                          getColumnClassName?.(header.column.id),
                        )}
                        style={
                          showColumnWidths
                            ? {
                                width: header.getSize(),
                              }
                            : undefined
                        }
                        data-no-row-click={
                          header.column.id === "select" ? true : undefined
                        }
                        onClick={
                          header.column.id === "select"
                            ? handleSelectAllClick
                            : undefined
                        }
                      >
                        {header.column.id === "select" ? (
                          <SelectAllCheckbox
                            checked={selectAllChecked}
                            onCheckedChange={(checked) =>
                              table.toggleAllPageRowsSelected(checked)
                            }
                            selectionAriaLabel={selectionAriaLabel}
                          />
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody className={cn(isEmpty ? "h-full" : null)}>
                {isEmpty ? (
                  <TableRow className="h-full hover:bg-transparent">
                    <TableCell
                      colSpan={table.getAllColumns().length}
                      className="h-full p-0"
                    >
                      <div className="flex min-h-36 h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
                        {emptyLabel}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      className={cn(
                        "group border-b transition-colors duration-150 hover:bg-muted/50",
                        row.getIsSelected() ? "bg-muted" : null,
                        getRowHref
                          ? "cursor-pointer focus-within:bg-muted/50"
                          : null,
                        getRowClassName?.(row.original),
                      )}
                      data-selected={row.getIsSelected() ? "true" : undefined}
                      onClick={
                        getRowHref
                          ? (event) =>
                              openRow(
                                event,
                                row.original,
                                event.ctrlKey || event.metaKey,
                              )
                          : undefined
                      }
                      onAuxClick={
                        getRowHref
                          ? (event) => {
                              if (event.button === 1)
                                openRow(event, row.original, true);
                            }
                          : undefined
                      }
                    >
                      {row.getAllCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            // Tighter on phones, where cells stack metadata.
                            "py-2 align-middle sm:py-3",
                            cell.column.id === "select"
                              ? ["px-2", selectionColumnClassName]
                              : "px-3",
                            getColumnClassName?.(cell.column.id),
                          )}
                          style={
                            showColumnWidths
                              ? {
                                  width: cell.column.getSize(),
                                }
                              : undefined
                          }
                          data-no-row-click={
                            cell.column.id === "select" ? true : undefined
                          }
                          onClick={
                            cell.column.id === "select"
                              ? () => handleSelectRowClick(row)
                              : undefined
                          }
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div
            className={cn(
              "flex min-h-12 items-center justify-between gap-2 border-t bg-muted/50 px-4 py-2",
              footerClassName,
            )}
          >
            {/* Announces the new count when search or filters change it. */}
            <p
              role="status"
              className="min-w-0 truncate text-sm text-muted-foreground"
            >
              {[
                summary,
                hasPages
                  ? pageLabel(pagination.pageIndex + 1, totalPageCount)
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              {showPageSizeSelect ? (
                // Phones keep the default page size; the row stays one line.
                <div className="flex items-center gap-2 text-sm text-muted-foreground max-sm:hidden">
                  <span className="whitespace-nowrap">{pageSizeLabel}</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={(value) => onPageSizeChange?.(Number(value))}
                    disabled={isLoading}
                  >
                    <SelectTrigger
                      size="sm"
                      className="border-border"
                      aria-label={pageSizeLabel}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end">
                      {pageSizeOptions?.map((option) => (
                        <SelectItem key={option} value={String(option)}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              {hasPages ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => table.previousPage()}
                    disabled={isLoading || !table.getCanPreviousPage()}
                    aria-label={prevLabel}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => table.nextPage()}
                    disabled={isLoading || !table.getCanNextPage()}
                    aria-label={nextLabel}
                  >
                    <ChevronRight />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
