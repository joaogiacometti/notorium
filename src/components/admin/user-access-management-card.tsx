"use client";

import { MoreVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateUserAccessStatus } from "@/app/actions/account";
import {
  type ManagerColumn,
  ManagerDataTable,
} from "@/components/shared/manager-data-table";
import {
  OptionSelect,
  type SelectOption,
} from "@/components/shared/option-select";
import { SearchInput } from "@/components/shared/search-input";
import { StatusToneBadge } from "@/components/shared/status-tone-badge";
import { TableHeaderLabel } from "@/components/shared/table-header-label";
import { useManagerPageState } from "@/components/shared/use-manager-page-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ManagedUser } from "@/lib/auth/access-control";
import { resolveActionErrorMessage } from "@/lib/server/server-action-errors";
import type { StatusTone } from "@/lib/ui/status-tones";

interface UserAccessManagementCardProps {
  users: ManagedUser[];
}

type AccessStatus = ManagedUser["accessStatus"];

const PAGE_SIZE = 25;

const accessStatusBadges = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  blocked: { label: "Blocked", tone: "danger" },
} satisfies Record<AccessStatus, { label: string; tone: StatusTone }>;

const statusFilterOptions: SelectOption<AccessStatus | "all">[] = [
  { value: "all", label: "All" },
  ...Object.entries(accessStatusBadges).map(([status, { label }]) => ({
    value: status as AccessStatus,
    label,
  })),
];

function getColumns(
  onStatusChange: (userId: string, accessStatus: AccessStatus) => void,
  isBusy: (userId: string) => boolean,
): ManagerColumn<ManagedUser>[] {
  return [
    {
      id: "name",
      // max-w-0 lets the widths win over content width, so text truncates.
      className: "w-full max-w-0 sm:w-[45%]",
      header: <TableHeaderLabel>Name</TableHeaderLabel>,
      cell: (user) => (
        <div className="min-w-0 py-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground sm:hidden">
            {user.email}
          </p>
        </div>
      ),
    },
    {
      id: "email",
      // Phones show the email beneath the name instead.
      className: "max-sm:hidden w-[40%] max-w-0",
      header: <TableHeaderLabel>Email</TableHeaderLabel>,
      cell: (user) => (
        <p className="truncate text-sm text-muted-foreground">{user.email}</p>
      ),
    },
    {
      id: "status",
      className: "w-28 min-w-28",
      header: <TableHeaderLabel>Status</TableHeaderLabel>,
      cell: (user) => {
        const status = accessStatusBadges[user.accessStatus];
        return (
          <StatusToneBadge tone={status.tone}>{status.label}</StatusToneBadge>
        );
      },
    },
    {
      id: "actions",
      className: "w-14 min-w-14",
      header: <span className="sr-only">Actions</span>,
      cell: (user) => {
        const userId = user.id;
        const disabled = isBusy(userId);
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open user actions"
                disabled={disabled}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={disabled}
                onClick={() => onStatusChange(userId, "approved")}
              >
                Approve
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={disabled}
                onClick={() => onStatusChange(userId, "pending")}
              >
                Set pending
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={disabled}
                onClick={() => onStatusChange(userId, "blocked")}
              >
                Block
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];
}

/**
 * Admin user access list: the same flat toolbar, table, and footer as the
 * flashcards manager.
 */
export function UserAccessManagementCard({
  users,
}: Readonly<UserAccessManagementCardProps>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  // Search and filter changes go back to the first page.
  const {
    searchQuery,
    setSearchQuery,
    filter: statusFilter,
    setFilter: setStatusFilter,
    pageIndex: page,
    setPageIndex: setPage,
  } = useManagerPageState<AccessStatus | "all">({ initialFilter: "pending" });

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter(
    (user) =>
      (statusFilter === "all" || user.accessStatus === statusFilter) &&
      (normalizedSearch.length === 0 ||
        user.name.toLowerCase().includes(normalizedSearch) ||
        user.email.toLowerCase().includes(normalizedSearch)),
  );
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  // A status change can empty the last page; stay on the last one left.
  const pageIndex = Math.min(page, pageCount - 1);

  function updateStatus(userId: string, accessStatus: AccessStatus) {
    setUpdatingUserId(userId);
    startTransition(async () => {
      const result = await updateUserAccessStatus({ userId, accessStatus });
      if (!result.success) {
        toast.error(resolveActionErrorMessage(result));
        setUpdatingUserId(null);
        return;
      }
      toast.success("Access status updated.");
      setUpdatingUserId(null);
      router.refresh();
    });
  }

  if (users.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
        No other users yet.
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-2">
        <SearchInput
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search name or email…"
          aria-label="Search users"
        />
        <div className="flex min-h-9 items-center gap-2">
          <OptionSelect
            aria-label="Filter by status"
            className="w-32"
            value={statusFilter}
            options={statusFilterOptions}
            onValueChange={setStatusFilter}
          />
        </div>
      </div>
      <Card className="min-w-0 overflow-hidden rounded-lg bg-card py-0">
        <ManagerDataTable
          data={filteredUsers}
          columns={getColumns(
            updateStatus,
            (userId) => isPending || updatingUserId === userId,
          )}
          pageIndex={pageIndex}
          pageSize={PAGE_SIZE}
          onPageIndexChange={setPage}
          summary={`${filteredUsers.length} of ${users.length} users`}
          emptyLabel="No users match your search or filter."
          getRowId={(user) => user.id}
          getRowClassName={(user) =>
            user.id === updatingUserId ? "opacity-60" : ""
          }
        />
      </Card>
    </div>
  );
}
