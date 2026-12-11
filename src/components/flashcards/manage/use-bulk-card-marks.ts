"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  saveFlashcardsArchived,
  saveFlashcardsStudyLater,
} from "@/components/flashcards/shared/save-flashcard-mark";
import type {
  FlashcardManageItem,
  FlashcardSelectionItem,
} from "@/features/flashcards/types";

/** What the bulk Study later button does; null when no selected card can take it. */
export type BulkStudyLaterIntent = "mark" | "clear" | null;
export type BulkArchiveIntent = "archive" | "unarchive";

type MarkableItem =
  | Pick<FlashcardManageItem, "id" | "studyLaterAt" | "archivedAt">
  | FlashcardSelectionItem;

type PendingBulkMarkAction = "studyLater" | "archive";

interface BulkMarkConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}

function isArchived(card: MarkableItem): boolean {
  return "archived" in card ? card.archived : card.archivedAt !== null;
}

function isStudyLater(card: MarkableItem): boolean {
  return "studyLater" in card ? card.studyLater : card.studyLaterAt !== null;
}

function pluralizeFlashcards(count: number): string {
  return `${count} ${count === 1 ? "flashcard" : "flashcards"}`;
}

/**
 * Bulk buttons act like a toggle over the selection: they set the mark unless
 * every eligible card already has it, in which case they clear it. Archived
 * cards cannot take a study-later mark (the server skips them), so they do
 * not count toward it.
 *
 * @example
 * resolveBulkMarkIntents(selectedRows); // { studyLater: "mark", archive: "archive" }
 */
export function resolveBulkMarkIntents(selected: MarkableItem[]): {
  studyLater: BulkStudyLaterIntent;
  archive: BulkArchiveIntent;
} {
  const active = selected.filter((card) => !isArchived(card));
  let studyLater: BulkStudyLaterIntent = null;
  if (active.length > 0) {
    studyLater = active.every((card) => isStudyLater(card)) ? "clear" : "mark";
  }
  const allArchived =
    selected.length > 0 && selected.every((card) => isArchived(card));

  return { studyLater, archive: allArchived ? "unarchive" : "archive" };
}

function showUndoToast(message: string, undo: () => Promise<void>) {
  let undone = false;
  toast(message, {
    action: {
      label: "Undo",
      onClick: () => {
        if (undone) return;
        undone = true;
        void undo();
      },
    },
  });
}

function buildConfirmationCopy(
  action: PendingBulkMarkAction,
  intents: { studyLater: BulkStudyLaterIntent; archive: BulkArchiveIntent },
  totalCount: number,
  activeCount: number,
): Omit<
  BulkMarkConfirmation,
  "isPending" | "onConfirm" | "onOpenChange"
> | null {
  if (action === "archive") {
    if (intents.archive === "unarchive") {
      return {
        title: "Unarchive flashcards",
        description: `Return ${pluralizeFlashcards(totalCount)} to review.`,
        confirmLabel: "Unarchive",
        pendingLabel: "Unarchiving…",
      };
    }
    return {
      title: "Archive flashcards",
      description: `Archive ${pluralizeFlashcards(totalCount)}. Archived cards leave review and lose their study later mark.`,
      confirmLabel: "Archive",
      pendingLabel: "Archiving…",
    };
  }

  if (intents.studyLater === null || activeCount === 0) return null;
  if (intents.studyLater === "clear") {
    return {
      title: "Clear study later",
      description: `Clear the study later mark from ${pluralizeFlashcards(activeCount)}.`,
      confirmLabel: "Clear",
      pendingLabel: "Clearing…",
    };
  }
  return {
    title: "Mark flashcards for study later",
    description: `Mark ${pluralizeFlashcards(activeCount)} for study later.`,
    confirmLabel: "Study later",
    pendingLabel: "Saving…",
  };
}

export type BulkCardMarks = ReturnType<typeof useBulkCardMarks>;

/**
 * Bulk Study later and Archive for the manage table's current selection.
 * Both always confirm before writing (matching bulk Delete, Reset, and Move)
 * and offer an Undo toast after saving.
 *
 * @example
 * const marks = useBulkCardMarks({ flashcards, selectedIds, selectedMarksById, onSaved: clearSelection });
 */
export function useBulkCardMarks({
  flashcards,
  selectedIds,
  selectedMarksById,
  onSaved,
}: Readonly<{
  flashcards: FlashcardManageItem[];
  selectedIds: string[];
  selectedMarksById?: Readonly<Record<string, FlashcardSelectionItem>>;
  onSaved: () => void;
}>) {
  const queryClient = useQueryClient();
  const [isSaving, startTransition] = useTransition();
  const [pendingAction, setPendingAction] =
    useState<PendingBulkMarkAction | null>(null);
  const pageCardsById = new Map(flashcards.map((card) => [card.id, card]));
  const selected: MarkableItem[] = [];
  for (const id of selectedIds) {
    const item = pageCardsById.get(id) ?? selectedMarksById?.[id];
    if (item) selected.push(item);
  }
  const ids = selected.map((card) => card.id);
  const activeCount = selected.filter((card) => !isArchived(card)).length;
  const intents = resolveBulkMarkIntents(selected);

  function runBulkMark({
    save,
    toastMessage,
    undo,
  }: {
    save: () => Promise<unknown>;
    toastMessage: string;
    undo?: () => Promise<void>;
  }) {
    if (isSaving) return;
    startTransition(async () => {
      if (!(await save())) return;
      setPendingAction(null);
      onSaved();
      if (undo) showUndoToast(toastMessage, undo);
    });
  }

  function executeStudyLater() {
    if (intents.studyLater === null || ids.length === 0) return;
    const marking = intents.studyLater === "mark";
    const targetIds = [...ids];
    const affectedCount = activeCount;
    const changedIds = selected
      .filter((card) =>
        marking ? !isArchived(card) && !isStudyLater(card) : isStudyLater(card),
      )
      .map((card) => card.id);

    runBulkMark({
      save: () => saveFlashcardsStudyLater(queryClient, targetIds, marking),
      toastMessage: marking
        ? `${pluralizeFlashcards(affectedCount)} marked for study later`
        : `Cleared study later for ${pluralizeFlashcards(affectedCount)}`,
      undo:
        changedIds.length > 0
          ? async () => {
              await saveFlashcardsStudyLater(queryClient, changedIds, !marking);
            }
          : undefined,
    });
  }

  function executeArchive() {
    if (ids.length === 0) return;
    const archiving = intents.archive === "archive";
    const targetIds = [...ids];
    const changedIds = selected
      .filter((card) => (archiving ? !isArchived(card) : isArchived(card)))
      .map((card) => card.id);
    const hadStudyLaterIds = archiving
      ? selected
          .filter((card) => !isArchived(card) && isStudyLater(card))
          .map((card) => card.id)
      : [];

    runBulkMark({
      save: () => saveFlashcardsArchived(queryClient, targetIds, archiving),
      toastMessage: archiving
        ? `${pluralizeFlashcards(targetIds.length)} archived`
        : `${pluralizeFlashcards(targetIds.length)} unarchived`,
      undo:
        changedIds.length > 0
          ? async () => {
              const restored = await saveFlashcardsArchived(
                queryClient,
                changedIds,
                !archiving,
              );
              if (restored && hadStudyLaterIds.length > 0) {
                await saveFlashcardsStudyLater(
                  queryClient,
                  hadStudyLaterIds,
                  true,
                );
              }
            }
          : undefined,
    });
  }

  const confirmationCopy =
    pendingAction && ids.length > 0
      ? buildConfirmationCopy(pendingAction, intents, ids.length, activeCount)
      : null;

  const confirmation: BulkMarkConfirmation | null = confirmationCopy
    ? {
        ...confirmationCopy,
        isPending: isSaving,
        onConfirm: () => {
          if (pendingAction === "studyLater") executeStudyLater();
          else if (pendingAction === "archive") executeArchive();
        },
        onOpenChange: (open) => {
          if (!open && !isSaving) setPendingAction(null);
        },
      }
    : null;

  return {
    intents,
    isSaving,
    confirmation,
    applyStudyLater: () => {
      if (intents.studyLater === null || ids.length === 0) return;
      setPendingAction("studyLater");
    },
    applyArchive: () => {
      if (ids.length === 0) return;
      setPendingAction("archive");
    },
  };
}
