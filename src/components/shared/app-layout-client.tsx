"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AssistantAppFrame } from "@/components/assistant/assistant-app-frame";
import { AssistantWorkspaceProvider } from "@/components/assistant/assistant-workspace-provider";
import { StudyAssistant } from "@/components/assistant/study-assistant";
import { AppSidebar } from "@/components/navbar/app-sidebar";
import { GlobalSearch } from "@/components/navbar/global-search";
import {
  isSectionActive,
  sidebarRowTone,
} from "@/components/navbar/sidebar-nav-row";
import { sidebarSections } from "@/components/navbar/sidebar-sections";
import { DueCountContext } from "@/components/shared/due-count-context";
import { MobileSidebarSheet } from "@/components/shared/mobile-sidebar-sheet";
import { ReviewReturnProvider } from "@/components/shared/review-return-context";
import { SidebarCollapseProvider } from "@/components/shared/sidebar-collapse-context";
import { SidebarCollapseToggle } from "@/components/shared/sidebar-collapse-toggle";
import { useSidebarCollapsed } from "@/components/shared/use-sidebar-collapsed";
import type { FolderTree } from "@/features/folders/types";
import { isReviewSessionPath } from "@/lib/navigation/detail-page-back-link";
import { isEditableTarget } from "@/lib/shortcuts/event-target";
import { cn } from "@/lib/utils";

interface AppLayoutClientProps {
  tree: FolderTree | null;
  accountName: string;
  email: string;
  isAdmin: boolean;
  userId: string;
  initialSidebarCollapsed: boolean;
  children: React.ReactNode;
}

/**
 * Collapsed sidebar icon rail shown when the sidebar is collapsed.
 * Displays the expand toggle plus icon-only nav links (RemNote style).
 */
function CollapsedSidebar({
  onOpenSearch,
  dueFlashcardCount,
}: Readonly<{
  onOpenSearch: () => void;
  dueFlashcardCount: number;
}>) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-12 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
      <div className="sticky top-0 flex h-svh flex-col items-center gap-0.5">
        <div className="mb-2.5 flex h-14 w-full shrink-0 items-center justify-center border-b border-sidebar-border">
          <SidebarCollapseToggle />
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search"
          className={cn(
            "flex size-9 items-center justify-center rounded-md",
            sidebarRowTone(false),
          )}
        >
          <MagnifyingGlassIcon aria-hidden className="size-4.5" />
        </button>

        {sidebarSections.map((link) => {
          const due = link.review ? dueFlashcardCount : 0;
          const active = isSectionActive(pathname, link.href, link.exact);
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              aria-label={due > 0 ? `${link.label} ${due} due` : link.label}
              className={cn(
                "relative flex size-9 items-center justify-center rounded-md",
                sidebarRowTone(active),
              )}
            >
              <Icon aria-hidden className="size-4.5" />
              {due > 0 ? (
                <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
              ) : null}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

export function AppLayoutClient({
  tree,
  accountName,
  email,
  isAdmin,
  userId,
  initialSidebarCollapsed,
  children,
}: Readonly<AppLayoutClientProps>) {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const { collapsed, setCollapsed } = useSidebarCollapsed(
    initialSidebarCollapsed,
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "b") return;
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.altKey || e.shiftKey) return;
      if (isEditableTarget(e.target)) return;

      e.preventDefault();
      setCollapsed(!collapsed);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [collapsed, setCollapsed]);

  // Review sessions are distraction-free pages without the sidebar.
  const showSidebar = tree != null && !isReviewSessionPath(pathname);

  // The sidebar mounts twice (mobile sheet + desktop aside), so the keyboard
  // dialogs live here in the shell to keep a single listener and dialog.
  const sidebar = tree ? (
    <AppSidebar
      tree={tree}
      accountName={accountName}
      email={email}
      isAdmin={isAdmin}
      onOpenSearch={() => setSearchOpen(true)}
    />
  ) : null;

  // When the sidebar is collapsed, a thin strip with the expand toggle
  // remains visible (RemNote style) instead of disappearing entirely.
  const mainRow = showSidebar ? (
    <SidebarCollapseProvider value={{ collapsed, setCollapsed }}>
      <div className="flex min-h-dvh">
        {collapsed ? (
          <CollapsedSidebar
            onOpenSearch={() => setSearchOpen(true)}
            dueFlashcardCount={tree?.dueFlashcardCount ?? 0}
          />
        ) : (
          <aside className="hidden w-72 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
            <div className="sticky top-0 flex h-svh flex-col px-2 pb-3">
              {sidebar}
            </div>
          </aside>
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </SidebarCollapseProvider>
  ) : (
    <div className="flex min-h-dvh">
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );

  const shell = showSidebar ? (
    <MobileSidebarSheet sidebar={sidebar}>{mainRow}</MobileSidebarSheet>
  ) : (
    mainRow
  );

  const content = (
    <div className="min-h-dvh bg-background">
      {userId ? (
        <GlobalSearch
          userId={userId}
          open={searchOpen}
          onOpenChange={setSearchOpen}
        >
          <DueCountContext.Provider value={tree?.dueFlashcardCount ?? 0}>
            {shell}
          </DueCountContext.Provider>
          <StudyAssistant />
        </GlobalSearch>
      ) : (
        shell
      )}
    </div>
  );
  return (
    <ReviewReturnProvider>
      {userId ? (
        <AssistantWorkspaceProvider>
          <AssistantAppFrame>{content}</AssistantAppFrame>
        </AssistantWorkspaceProvider>
      ) : (
        content
      )}
    </ReviewReturnProvider>
  );
}
