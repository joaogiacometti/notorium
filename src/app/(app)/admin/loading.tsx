import { AdminPageHeader } from "@/components/admin/admin-page-header";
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
        <AdminPageHeader />
        {/* Mirrors the user list: search and status filter, then the table. */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-32" />
          </div>
          <div className="overflow-hidden rounded-lg border bg-card">
            <TableSkeleton
              headerClassName="py-3"
              // Phones hide the email column, as the table does.
              columnsClassName="grid-cols-[minmax(0,1fr)_5rem_2.25rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem_2.25rem]"
              headers={[
                { className: "h-4 w-16" },
                { className: "h-4 w-14 max-sm:hidden" },
                { className: "h-4 w-14" },
                { content: <div /> },
              ]}
              rows={[
                [
                  { className: "h-5 w-full" },
                  { className: "h-5 w-full max-sm:hidden" },
                  { className: "h-5 w-full" },
                  { className: "size-8 self-center" },
                ],
              ]}
              rowClassName="py-2.5"
              rowCount={3}
              footer={[
                { className: "mr-auto h-4 w-40" },
                { className: "size-8" },
                { className: "size-8" },
              ]}
            />
          </div>
        </div>
      </DetailPageLayout>
    </main>
  );
}
