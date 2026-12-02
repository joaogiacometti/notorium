"use client";

import { useState } from "react";
import { FlashcardsManager } from "@/components/flashcards/manage/flashcards-manager";
import { FlashcardReviewLoadingBody } from "@/components/flashcards/review/flashcard-review-loading";
import { ReviewHubView } from "@/components/flashcards/review/review-hub-view";
import { FolderScopeFilter } from "@/components/flashcards/shared/folder-scope-filter";
import type { FlashcardReviewSummary } from "@/features/flashcard-review/types";
import type { FlashcardManagePage } from "@/features/flashcards/types";
import type { FlashcardManageFilter } from "@/features/flashcards/validation";
import type { FlashcardsView } from "@/features/flashcards/view";
import type { FolderOption } from "@/features/folders/types";
import {
  getFlashcardExamSessionHref,
  getFlashcardReviewSessionHref,
} from "@/lib/navigation/detail-page-back-link";

interface FlashcardsPageClientProps {
  currentView: FlashcardsView;
  scopedFolderId?: string;
  initialSearch?: string;
  initialFilter?: FlashcardManageFilter;
  initialPageSize: number;
  folders: FolderOption[];
  initialManagePageData: FlashcardManagePage;
  reviewSummary: FlashcardReviewSummary;
}

/**
 * Flashcards hub. There is no in-page tree: review runs globally (or scoped
 * when the sidebar deep-links a folder), and manage lists every card with a
 * folder filter. Scope lives in the `?folderId` URL param.
 */
export function FlashcardsPageClient({
  currentView,
  scopedFolderId,
  initialSearch,
  initialFilter,
  initialPageSize,
  folders,
  initialManagePageData,
  reviewSummary,
}: Readonly<FlashcardsPageClientProps>) {
  const scopeKey = `${currentView}:${scopedFolderId ?? "all"}`;
  const [isFolderChanging, setIsFolderChanging] = useState(false);

  if (currentView === "manage") {
    // The manager keys on the scope, so the filter inside it remounts once
    // the new folder arrives and reports the change as settled.
    return (
      <FlashcardsManager
        key={scopeKey}
        folderFilter={
          <FolderScopeFilter
            folders={folders}
            view={currentView}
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

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <FolderScopeFilter
        folders={folders}
        view={currentView}
        selectedFolderId={scopedFolderId}
        onPendingChange={setIsFolderChanging}
      />
      {isFolderChanging ? (
        <FlashcardReviewLoadingBody />
      ) : (
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <ReviewHubView
            hasDueCards={reviewSummary.dueCount > 0}
            dueBadgeText={`${reviewSummary.dueCount} due`}
            hasExamCards={reviewSummary.totalCount > 0}
            examBadgeText={`${reviewSummary.totalCount} ${
              reviewSummary.totalCount === 1 ? "card" : "cards"
            }`}
            examScopeLabel={
              scopedFolderId ? "All cards in folder" : "All flashcards"
            }
            reviewHref={getFlashcardReviewSessionHref(scopedFolderId)}
            examHref={getFlashcardExamSessionHref(scopedFolderId)}
          />
        </div>
      )}
    </div>
  );
}
