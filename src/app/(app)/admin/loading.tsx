import { DetailPageLayout } from "@/components/shared/detail-page-layout";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <main>
      <DetailPageLayout
        breadcrumb={{ current: { label: "Admin", icon: "shield" } }}
        maxWidth="3xl"
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Manage user access and approval states.
        </p>
        {/* Mirrors the user list: single-row search and status filter, then the frameless list. */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Skeleton className="h-9 min-w-0 flex-1" />
            <Skeleton className="h-9 w-32 shrink-0" />
          </div>
          <TableSkeleton
            // Phones hide the email column, as the table does.
            columnsClassName="grid-cols-[minmax(0,1fr)_5rem_2.75rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem_2.75rem]"
            rows={[
              [
                { className: "h-4 w-3/4" },
                { className: "h-3.5 w-4/5 max-sm:hidden" },
                { className: "h-5.5 w-17" },
                // The row menu sets the row height.
                { content: <div className="h-7" /> },
              ],
            ]}
            rowCount={5}
            footer={[
              { className: "mr-auto h-3.5 w-32" },
              { className: "size-8" },
              { className: "size-8" },
            ]}
          />
        </div>
      </DetailPageLayout>
    </main>
  );
}
