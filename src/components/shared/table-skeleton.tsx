import { Fragment, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface TableSkeletonCell {
  className?: string;
  content?: ReactNode;
}

interface TableSkeletonProps {
  /** Grid columns as utilities, e.g. `grid-cols-[1fr_5rem] sm:grid-cols-[…]`. */
  columnsClassName: string;
  rowCount?: number;
  rows: TableSkeletonCell[] | TableSkeletonCell[][];
  footer?: TableSkeletonCell[];
  className?: string;
  rowClassName?: string;
  footerClassName?: string;
}

interface NormalizedRow {
  key: string;
  cells: TableSkeletonCell[];
}

function normalizeRows(
  rows: TableSkeletonProps["rows"],
  rowCount: number,
): NormalizedRow[] {
  if (rows.length === 0) {
    return [];
  }

  if (Array.isArray(rows[0])) {
    const nestedRows = rows as TableSkeletonCell[][];
    const source =
      nestedRows.length === 1 && rowCount > 1
        ? Array.from({ length: rowCount }, () => nestedRows[0])
        : nestedRows;
    return source.map((cells, i) => ({ key: `row-${i + 1}`, cells }));
  }

  return Array.from({ length: rowCount }, (_, i) => ({
    key: `row-${i + 1}`,
    cells: rows as TableSkeletonCell[],
  }));
}

function renderCell(
  cell: TableSkeletonCell,
  key: string,
  defaultClassName: string,
) {
  return (
    <Fragment key={key}>
      {cell.content ?? (
        <Skeleton className={cn(defaultClassName, cell.className)} />
      )}
    </Fragment>
  );
}

export function TableSkeleton({
  columnsClassName,
  rowCount = 6,
  rows,
  footer,
  className,
  rowClassName,
  footerClassName,
}: Readonly<TableSkeletonProps>) {
  const normalizedRows = normalizeRows(rows, rowCount);

  return (
    <div className={className}>
      <div className="border-t border-border/70">
        {normalizedRows.map((row) => (
          <div
            key={row.key}
            className={cn(
              "border-b border-border/60 px-2 py-2.5",
              rowClassName,
            )}
          >
            <div className={cn("grid items-center gap-3", columnsClassName)}>
              {row.cells.map((cell, columnIndex) =>
                renderCell(
                  cell,
                  `${row.key}-cell-${columnIndex + 1}`,
                  "h-5 w-full",
                ),
              )}
            </div>
          </div>
        ))}
      </div>
      {footer ? (
        <div
          className={cn(
            "flex min-h-10 items-center gap-1 border-t border-border/70 px-1 pt-2",
            footerClassName,
          )}
        >
          {footer.map((cell, index) =>
            renderCell(cell, `footer-${index + 1}`, "h-4 w-24"),
          )}
        </div>
      ) : null}
    </div>
  );
}
