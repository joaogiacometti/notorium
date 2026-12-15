"use client";

import { FolderTreeSidebar } from "@/components/folders/tree/folder-tree-sidebar";
import { AccountMenu } from "@/components/navbar/account-menu";
import { AppSidebarNav } from "@/components/navbar/app-sidebar-nav";
import { SidebarCollapseToggle } from "@/components/shared/sidebar-collapse-toggle";
import { NotoriumMark } from "@/components/shared/study-buddy";
import type { FolderTree } from "@/features/folders/types";

interface AppSidebarProps {
  tree: FolderTree;
  accountName: string;
  email: string;
  isAdmin: boolean;
  onOpenSearch: () => void;
}

export function AppSidebar({
  tree,
  accountName,
  email,
  isAdmin,
  onOpenSearch,
}: Readonly<AppSidebarProps>) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Same height and rule as the page top bar, so the two read as one line. */}
      <div className="-mx-2 flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
        <NotoriumMark className="size-8" />
        <span className="ml-2 text-lg font-extrabold tracking-tight">
          Notorium
        </span>
        <div className="ml-auto">
          <SidebarCollapseToggle />
        </div>
      </div>

      <AppSidebarNav
        onOpenSearch={onOpenSearch}
        dueFlashcardCount={tree.dueFlashcardCount}
      />

      <div className="mt-6 min-h-0 flex-1">
        <FolderTreeSidebar tree={tree.roots} />
      </div>
      <div className="mx-1 flex items-center border-t border-sidebar-border pt-2">
        <AccountMenu
          accountName={accountName}
          email={email}
          isAdmin={isAdmin}
          variant="sidebar"
        />
      </div>
    </div>
  );
}
