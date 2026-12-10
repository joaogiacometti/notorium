"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useTransition,
} from "react";
import {
  getSelectAllCheckedState,
  type SelectAllCheckedState,
  setRowsSelected,
  shouldIgnoreRowClick,
} from "@/components/shared/manager-data-table-helpers";
import { OptionSelect } from "@/components/shared/option-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export interface ManagerColumn<TRow> {
  id: string;
  header?: ReactNode;
  cell: (row: TRow) => ReactNode;
  /** Width and visibility classes for this column's header and body cells. */
  className?: string;
}

interface ManagerDataTableProps<TRow> {
  data: TRow[];
  columns: readonly ManagerColumn<TRow>[];
  emptyLabel: string;
  getRowId: (row: TRow) => string;
  getRowClassName?: (row: TRow) => string;
  /**
   * Makes a click anywhere on the row open this URL. It is a mouse shortcut
   * only: a cell must also render a real link to it for keyboard, screen
   * reader, and context-menu users.
   */
  getRowHref?: (row: TRow) => string;
  onPageIndexChange: (pageIndex: number) => void;
  pageIndex: number;
  /** Leads the footer's page label, e.g. the matching row count. */
  summary?: string;
  isLoading?: boolean;
  loadingDelayMs?: number;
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
}

const LOADING_MINIMUM_VISIBLE_MS = 250;

function SelectionCheckbox({
  checked,
  onCheckedChange,
  ariaLabel,
  className,
}: Readonly<{
  checked: SelectAllCheckedState;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  className: string;
}>) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <Checkbox
        checked={checked}
        onClick={(event) => event.stopPropagation()}
        onCheckedChange={(nextChecked) => onCheckedChange(Boolean(nextChecked))}
        aria-label={ariaLabel}
        className={cn(
          "pointer-events-none border-border text-muted-foreground/60 transition-opacity hover:opacity-100 data-[state=checked]:border-primary data-[state=checked]:opacity-100",
          className,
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
  onPageIndexChange,
  onPageSizeChange,
  pageIndex,
  summary,
  isLoading = false,
  loadingDelayMs = 150,
  loadingSkeleton,
  onSelectedRowIdsChange,
  pageCount,
  pageSize = 25,
  pageSizeLabel = "Rows per page",
  pageSizeOptions,
  selectedRowIds,
  selectionAriaLabel = "Select row",
  selectionColumnClassName,
}: Readonly<ManagerDataTableProps<TRow>>) {
  const router = useRouter();
  const [, startNavTransition] = useTransition();
  const showLoadingSkeleton = useSmoothedLoadingState(isLoading, {
    delayMs: loadingDelayMs,
    minimumVisibleMs: LOADING_MINIMUM_VISIBLE_MS,
  });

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
  const canPreviousPage = pageIndex > 0;
  const canNextPage = pageIndex + 1 < totalPageCount;
  const isEmpty = visibleRows.length === 0;
  const hasSelection = Boolean(onSelectedRowIdsChange);
  const selectedIds = selectedRowIds ?? [];
  const selectedIdSet = new Set(selectedIds);
  const visibleRowIds = visibleRows.map(getRowId);
  const selectAllChecked = getSelectAllCheckedState(
    visibleRowIds,
    selectedIdSet,
  );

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

  return (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
      aria-busy={isLoading}
    >
      {showLoadingSkeleton && loadingSkeleton ? (
        loadingSkeleton
      ) : (
        <>
          <div className="relative min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto">
            <Table className={cn(isEmpty ? "h-full" : null)}>
              <TableHeader>
                <TableRow className="border-b bg-muted/50 hover:bg-muted/50">
                  {hasSelection ? (
                    <TableHead
                      className={cn(
                        "sticky top-0 z-raised h-12 border-b bg-muted/50 px-2",
                        selectionColumnClassName,
                      )}
                      data-no-row-click
                      onClick={() =>
                        updateSelection(
                          visibleRowIds,
                          selectAllChecked !== true,
                        )
                      }
                    >
                      <SelectionCheckbox
                        checked={selectAllChecked}
                        onCheckedChange={(checked) =>
                          updateSelection(visibleRowIds, checked)
                        }
                        ariaLabel={selectionAriaLabel}
                        className="opacity-80"
                      />
                    </TableHead>
                  ) : null}
                  {columns.map((column) => (
                    <TableHead
                      key={column.id}
                      className={cn(
                        "sticky top-0 z-raised h-12 border-b bg-muted/50 px-3",
                        column.className,
                      )}
                    >
                      {column.header ?? null}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody className={cn(isEmpty ? "h-full" : null)}>
                {isEmpty ? (
                  <TableRow className="h-full hover:bg-transparent">
                    <TableCell
                      colSpan={columns.length + (hasSelection ? 1 : 0)}
                      className="h-full p-0"
                    >
                      <div className="flex min-h-36 h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
                        {emptyLabel}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((row, rowIndex) => {
                    const rowId = visibleRowIds[rowIndex];
                    const isSelected = selectedIdSet.has(rowId);

                    return (
                      <TableRow
                        key={rowId}
                        className={cn(
                          "group border-b transition-colors duration-150 hover:bg-muted/50",
                          isSelected ? "bg-muted" : null,
                          getRowHref
                            ? "cursor-pointer focus-within:bg-muted/50"
                            : null,
                          getRowClassName?.(row),
                        )}
                        data-selected={isSelected ? "true" : undefined}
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
                              // Tighter on phones, where cells stack metadata.
                              "px-2 py-2 align-middle sm:py-3",
                              selectionColumnClassName,
                            )}
                            data-no-row-click
                            onClick={() =>
                              updateSelection([rowId], !isSelected)
                            }
                          >
                            <SelectionCheckbox
                              checked={isSelected}
                              onCheckedChange={(checked) =>
                                updateSelection([rowId], checked)
                              }
                              ariaLabel={selectionAriaLabel}
                              className="opacity-70"
                            />
                          </TableCell>
                        ) : null}
                        {columns.map((column) => (
                          <TableCell
                            key={column.id}
                            className={cn(
                              // Tighter on phones, where cells stack metadata.
                              "px-3 py-2 align-middle sm:py-3",
                              column.className,
                            )}
                          >
                            {column.cell(row)}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-2 border-t bg-muted/50 px-4 py-2">
            {/* Announces the new count when search or filters change it. */}
            <p
              role="status"
              className="min-w-0 truncate text-sm text-muted-foreground"
            >
              {[
                summary,
                hasPages ? `Page ${pageIndex + 1} of ${totalPageCount}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              {onPageSizeChange &&
              pageSizeOptions &&
              pageSizeOptions.length > 0 ? (
                // Phones keep the default page size; the row stays one line.
                <div className="flex items-center gap-2 text-sm text-muted-foreground max-sm:hidden">
                  <span className="whitespace-nowrap">{pageSizeLabel}</span>
                  <OptionSelect
                    aria-label={pageSizeLabel}
                    size="sm"
                    className="border-border"
                    disabled={isLoading}
                    value={String(pageSize)}
                    options={pageSizeOptions.map((option) => ({
                      value: String(option),
                      label: String(option),
                    }))}
                    onValueChange={(value) => onPageSizeChange(Number(value))}
                  />
                </div>
              ) : null}
              {hasPages ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onPageIndexChange(pageIndex - 1)}
                    disabled={isLoading || !canPreviousPage}
                    aria-label="Previous"
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onPageIndexChange(pageIndex + 1)}
                    disabled={isLoading || !canNextPage}
                    aria-label="Next"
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
