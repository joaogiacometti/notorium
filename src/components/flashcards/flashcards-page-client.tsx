"use client";

import { useState } from "react";
import { FlashcardsManager } from "@/components/flashcards/manage/flashcards-manager";
import { FolderScopeFilter } from "@/components/flashcards/shared/folder-scope-filter";
import type { FlashcardManagePage } from "@/features/flashcards/types";
import type { FlashcardManageFilter } from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";

interface FlashcardsPageClientProps {
  scopedFolderId?: string;
  initialSearch?: string;
  initialFilter?: FlashcardManageFilter;
  initialPageSize: number;
  folders: FolderOption[];
  initialManagePageData: FlashcardManagePage;
}

/**
 * Flashcards list with its folder filter. Scope lives in the `?folderId` URL
 * param. Review lives in the sidebar, not on this page.
 */
export function FlashcardsPageClient({
  scopedFolderId,
  initialSearch,
  initialFilter,
  initialPageSize,
  folders,
  initialManagePageData,
}: Readonly<FlashcardsPageClientProps>) {
  const [isFolderChanging, setIsFolderChanging] = useState(false);

  // The manager keys on the scope, so the filter inside it remounts once the
  // new folder arrives and reports the change as settled.
  return (
    <FlashcardsManager
      key={scopedFolderId ?? "all"}
      folderFilter={
        <FolderScopeFilter
          folders={folders}
          selectedFolderId={scopedFolderId}
          onPendingChange={setIsFolderChanging}
          className="min-w-0 max-w-xs flex-1"
        />
      }
      isScopeChanging={isFolderChanging}
      initialPageData={initialManagePageData}
      initialFolderId={scopedFolderId}
      initialSearch={initialSearch}
      initialFilter={initialFilter}
      initialPageSize={initialPageSize}
    />
  );
}
