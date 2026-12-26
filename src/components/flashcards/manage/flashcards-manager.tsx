"use client";

import { LockIcon } from "@phosphor-icons/react/ssr";
import { useMemo, useState } from "react";
import { DeleteFlashcardDialog } from "@/components/flashcards/dialogs/delete-flashcard-dialog";
import { LazyCreateFlashcardDialog as CreateFlashcardDialog } from "@/components/flashcards/dialogs/lazy-create-flashcard-dialog";
import { ResetFlashcardDialog } from "@/components/flashcards/dialogs/reset-flashcard-dialog";
import { FlashcardsManagerReadFailure } from "@/components/flashcards/manage/flashcards-manager-read-failure";
import { FlashcardsManagerTable } from "@/components/flashcards/manage/flashcards-manager-table";
import { FlashcardsManagerToolbar } from "@/components/flashcards/manage/flashcards-manager-toolbar";
import { LazyBulkDeleteFlashcardsDialog as BulkDeleteFlashcardsDialog } from "@/components/flashcards/manage/lazy-bulk-delete-flashcards-dialog";
import { LazyBulkMoveFlashcardsDialog as BulkMoveFlashcardsDialog } from "@/components/flashcards/manage/lazy-bulk-move-flashcards-dialog";
import { LazyBulkResetFlashcardsDialog as BulkResetFlashcardsDialog } from "@/components/flashcards/manage/lazy-bulk-reset-flashcards-dialog";
import {
  closeStaleReview,
  startDrafting,
  TriageDraftDialogs,
  type TriageDrafting,
} from "@/components/flashcards/manage/triage-draft-dialogs";
import { arrangeDuplicateBlocks } from "@/components/flashcards/manage/triage-rows";
import { TriageProvider } from "@/components/flashcards/manage/triage-suggestion-cell";
import { useBulkCardMarks } from "@/components/flashcards/manage/use-bulk-card-marks";
import { useFlashcardCopy } from "@/components/flashcards/manage/use-flashcard-copy";
import { useFlashcardTriage } from "@/components/flashcards/manage/use-flashcard-triage";
import { useFlashcardsManagerController } from "@/components/flashcards/manage/use-flashcards-manager-controller";
import { FolderScopeFilter } from "@/components/flashcards/shared/folder-scope-filter";
import { useOptimisticCardMarks } from "@/components/flashcards/shared/use-optimistic-card-marks";
import { ActionConfirmationDialog } from "@/components/shared/action-confirmation-dialog";
import {
  getSelectAllCheckedState,
  setRowsSelected,
} from "@/components/shared/manager-data-table-helpers";
import type { FlashcardManagePage } from "@/features/flashcards/types";
import type { FlashcardsManageQueryInput } from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";
import { LIMITS } from "@/lib/config/limits";
import { getFlashcardDetailHref } from "@/lib/navigation/detail-page-back-link";
import { getStatusToneClasses } from "@/lib/ui/status-tones";

interface FlashcardsManagerProps {
  folders: FolderOption[];
  initialPageData: FlashcardManagePage;
  initialList: FlashcardsManageQueryInput;
}

export function FlashcardsManager({
  folders,
  initialPageData,
  initialList,
}: Readonly<FlashcardsManagerProps>) {
  const warningTone = getStatusToneClasses("warning");
  const { isCopying, copyFlashcardsById, copySelectedFlashcards } =
    useFlashcardCopy();
  const {
    dialog,
    flashcards: savedFlashcards,
    isAtFolderLimit,
    isScopeChanging,
    changeFolder,
    isSelectingAllMatching,
    managePageQuery,
    pageIndex,
    searchQuery,
    listContext,
    listHref,
    clearSelection,
    selectAllMatching,
    selectedFolderId,
    selectedFlashcardIds,
    selectedMarksById,
    filter,
    setFilter,
    setDialog,
    setPageIndex,
    setSearchQuery,
    setSelectedFlashcardIds,
    total,
    pageSize,
  } = useFlashcardsManagerController({
    initialPageData,
    initialList,
  });
  const {
    cards: flashcards,
    toggleStudyLater,
    setArchived,
  } = useOptimisticCardMarks(savedFlashcards);
  const bulkMarks = useBulkCardMarks({
    flashcards,
    selectedIds: selectedFlashcardIds,
    selectedMarksById,
    onSaved: clearSelection,
  });
  const [drafting, setDrafting] = useState<TriageDrafting | null>(null);
  const filtered = Boolean(filter || searchQuery.trim());
  const triage = useFlashcardTriage({
    archiveCard: (cardId) => setArchived(cardId, true),
    onDraft: (suggestion) =>
      // Drafts that finish during another review wait for the user.
      setDrafting((current) => current ?? startDrafting(suggestion)),
    onStale: (cardIds) => closeStaleReview(drafting, cardIds, setDrafting),
  });
  const pageIds = flashcards.map((card) => card.id);
  // While suggestions show, only their cards do, duplicates side by side.
  const triageRows = arrangeDuplicateBlocks(flashcards, triage.suggestionFor);
  const visibleRowIds = triageRows.rows.map((card) => card.id);
  const selectAllChecked = getSelectAllCheckedState(
    visibleRowIds,
    new Set(selectedFlashcardIds),
  );
  const maxSelectableTotal = Math.min(total, LIMITS.flashcardBulkSelectMax);
  const allMatchingSelected =
    !triageRows.triaging &&
    total > visibleRowIds.length &&
    selectedFlashcardIds.length >= total;
  const matchingAction =
    !triageRows.triaging &&
    selectAllChecked === true &&
    total > visibleRowIds.length &&
    selectedFlashcardIds.length < maxSelectableTotal
      ? {
          label:
            total > LIMITS.flashcardBulkSelectMax
              ? `Select first ${LIMITS.flashcardBulkSelectMax}`
              : `Select all ${total}`,
          isLoading: isSelectingAllMatching,
          onSelectAll: () => void selectAllMatching(),
        }
      : undefined;
  const isManageScopeLoading =
    isScopeChanging ||
    (managePageQuery.isFetching && managePageQuery.isPlaceholderData);
  const moveTarget = dialog?.kind === "move" ? dialog.target : null;
  const singleMoveIds = useMemo(
    () => (moveTarget ? [moveTarget.id] : null),
    [moveTarget],
  );

  const renderMainContent = () => {
    if (managePageQuery.isError) {
      return (
        <FlashcardsManagerReadFailure
          message="Could not load flashcards. Retry to refresh the list."
          retrying={managePageQuery.isFetching}
          onRetry={() => void managePageQuery.refetch()}
        />
      );
    }

    return (
      <TriageProvider triage={triage} blockPositions={triageRows.positions}>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <FlashcardsManagerTable
            flashcards={triageRows.rows}
            triaging={triageRows.triaging}
            total={total}
            selectedFlashcardIds={selectedFlashcardIds}
            pageIndex={pageIndex}
            listHref={listHref}
            pageSize={pageSize}
            isLoading={isManageScopeLoading}
            filtered={filtered}
            onEmptyAction={() => {
              if (filtered) {
                setFilter(undefined);
                setSearchQuery("");
              } else {
                setDialog({ kind: "create" });
              }
            }}
            showLapseCount={filter === "struggling"}
            onCopyRequested={(flashcardId) =>
              void copyFlashcardsById([flashcardId])
            }
            onMoveRequested={(target) => setDialog({ kind: "move", target })}
            onPageIndexChange={setPageIndex}
            onDeleteRequested={(target) =>
              setDialog({ kind: "delete", target })
            }
            onResetRequested={(target) => setDialog({ kind: "reset", target })}
            onStudyLaterToggleRequested={(item) =>
              toggleStudyLater(item, clearSelection)
            }
            onArchiveToggleRequested={(item) =>
              void setArchived(
                item.id,
                item.archivedAt === null,
                clearSelection,
              )
            }
            onSelectedFlashcardIdsChange={setSelectedFlashcardIds}
            getRowHref={(row) => getFlashcardDetailHref(row.id, listContext)}
          />
        </div>
      </TriageProvider>
    );
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <FlashcardsManagerToolbar
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        folderFilter={
          <FolderScopeFilter
            folders={folders}
            selectedFolderId={selectedFolderId}
            isPending={isScopeChanging}
            onChange={changeFolder}
            className="w-full"
          />
        }
        selectedFlashcardIds={
          managePageQuery.isError ? [] : selectedFlashcardIds
        }
        selectAll={{
          checked: selectAllChecked,
          allMatchingSelected,
          matchingAction,
          onToggle: (checked) => {
            if (checked) {
              setSelectedFlashcardIds(
                setRowsSelected(selectedFlashcardIds, visibleRowIds, true),
              );
            } else {
              clearSelection();
            }
          },
        }}
        filter={filter}
        onFilterChange={setFilter}
        triage={{
          analyzing: triage.analyzing,
          onAnalyze: () => void triage.analyze(flashcards),
          suggestionCount: triage.countFor(pageIds),
          onClear: triage.clear,
        }}
        isCopyingSelection={isCopying}
        onCopySelection={() =>
          void copySelectedFlashcards(flashcards, selectedFlashcardIds)
        }
        onOpenCreateDialog={() => setDialog({ kind: "create" })}
        onOpenBulkMoveDialog={() => setDialog({ kind: "bulk-move" })}
        onOpenBulkDeleteDialog={() => setDialog({ kind: "bulk-delete" })}
        onOpenBulkResetDialog={() => setDialog({ kind: "bulk-reset" })}
        onClearSelection={clearSelection}
        bulkMarks={bulkMarks}
      />
      {selectedFolderId && isAtFolderLimit && (
        <div
          className={`flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm ${warningTone.border} ${warningTone.bg}`}
        >
          <LockIcon
            aria-hidden
            className={`size-4.5 shrink-0 ${warningTone.text}`}
          />
          <p className={warningTone.text}>
            {`You've reached the limit of ${LIMITS.maxFlashcardsPerFolder} flashcards per folder. Please delete existing ones to create more.`}
          </p>
        </div>
      )}
      {renderMainContent()}
      <CreateFlashcardDialog
        open={dialog?.kind === "create"}
        onOpenChange={(open) => setDialog(open ? { kind: "create" } : null)}
        onCreated={clearSelection}
        folderId={selectedFolderId}
      />
      <TriageDraftDialogs
        drafting={drafting}
        onDraftingChange={setDrafting}
        triage={triage}
        onSaved={clearSelection}
      />
      <BulkDeleteFlashcardsDialog
        ids={selectedFlashcardIds}
        open={dialog?.kind === "bulk-delete"}
        onOpenChange={(open) =>
          setDialog(open ? { kind: "bulk-delete" } : null)
        }
        onDeleted={(_ids) => {
          clearSelection();
          setDialog(null);
        }}
      />
      <BulkMoveFlashcardsDialog
        ids={selectedFlashcardIds}
        open={dialog?.kind === "bulk-move"}
        onOpenChange={(open) => setDialog(open ? { kind: "bulk-move" } : null)}
        onMoved={() => {
          clearSelection();
          setDialog(null);
        }}
      />
      {moveTarget && singleMoveIds && (
        <BulkMoveFlashcardsDialog
          ids={singleMoveIds}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onMoved={() => {
            setDialog(null);
            clearSelection();
          }}
        />
      )}
      <BulkResetFlashcardsDialog
        ids={selectedFlashcardIds}
        open={dialog?.kind === "bulk-reset"}
        onOpenChange={(open) => setDialog(open ? { kind: "bulk-reset" } : null)}
        onReset={(_ids) => {
          clearSelection();
          setDialog(null);
        }}
      />
      {bulkMarks.confirmation && (
        <ActionConfirmationDialog
          open
          onOpenChange={bulkMarks.confirmation.onOpenChange}
          title={bulkMarks.confirmation.title}
          description={bulkMarks.confirmation.description}
          confirmLabel={bulkMarks.confirmation.confirmLabel}
          confirmVariant="default"
          isPending={bulkMarks.confirmation.isPending}
          preventEscapeClose={bulkMarks.confirmation.isPending}
          onConfirm={bulkMarks.confirmation.onConfirm}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteFlashcardDialog
          flashcardId={dialog.target.id}
          flashcardFront={dialog.target.front}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onDeleted={() => {
            setDialog(null);
            clearSelection();
          }}
        />
      )}
      {dialog?.kind === "reset" && (
        <ResetFlashcardDialog
          flashcardId={dialog.target.id}
          flashcardFront={dialog.target.front}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onReset={() => {
            setDialog(null);
            clearSelection();
          }}
        />
      )}
    </div>
  );
}
