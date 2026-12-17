"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { createFlashcards } from "@/app/actions/flashcards";
import type { FlashcardProposalControls } from "@/components/assistant/use-flashcard-proposals";
import { LazyCreateFlashcardDialog } from "@/components/flashcards/dialogs/lazy-create-flashcard-dialog";
import {
  DraftedCardList,
  DraftedCardsError,
  draftEditorProps,
  useDraftedCardSave,
  withRowKept,
} from "@/components/flashcards/shared/drafted-card-list";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { FolderSelect } from "@/components/shared/folder-select";
import { useCreateInlineFolderPicker } from "@/components/shared/use-create-inline-folder-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AssistantFlashcardProposalPart } from "@/features/assistant/types";
import {
  adoptSavedFolder,
  type FlashcardFormValues,
  pendingNewFolderPath,
} from "@/features/flashcards/validation";
import { findFolderByPath } from "@/features/folders/paths";
import type { FolderOption } from "@/features/folders/types";
import {
  invalidateFlashcardViews,
  invalidateFolderViews,
} from "@/lib/client-cache/invalidation";

interface AssistantFlashcardProposalProps {
  proposal: AssistantFlashcardProposalPart;
  /** True while the chat streams; decisions wait for the reply to end. */
  busy: boolean;
  proposals: FlashcardProposalControls;
}

/**
 * Cards the assistant proposed in one tool call, reviewed in chat: the same
 * list as a triage split, with one folder for the batch. Nothing is saved
 * until the user creates the kept cards; Dismiss drops them all. A proposal
 * left open when the user sends another message can still be decided.
 *
 * @example
 * <AssistantFlashcardProposal proposal={part} busy={busy} proposals={proposals} />
 */
export function AssistantFlashcardProposal({
  proposal,
  busy,
  proposals,
}: Readonly<AssistantFlashcardProposalProps>) {
  const note = "text-xs text-muted-foreground";
  if (proposal.state === "output-error") {
    return (
      <p className={note}>
        These flashcards could not be drafted. Ask again to retry.
      </p>
    );
  }
  const review = proposals.get(proposal.toolCallId);
  if (!review) {
    return (
      <div role="status" className="space-y-3 rounded-lg border bg-card p-3">
        <span className="sr-only">Drafting flashcards</span>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    );
  }
  if (review.status === "dismissed") {
    return <p className={note}>Flashcards dismissed.</p>;
  }
  if (review.status === "created") {
    const created = review.drafts.length - review.leftOut.size;
    return (
      <p className={note}>
        {`Created ${created} ${created === 1 ? "card" : "cards"}.`}
      </p>
    );
  }
  return (
    <ProposedCardsReview
      toolCallId={proposal.toolCallId}
      drafts={review.drafts}
      leftOut={review.leftOut}
      busy={busy}
      proposals={proposals}
    />
  );
}

function ProposedCardsReview({
  toolCallId,
  drafts: proposed,
  leftOut,
  busy,
  proposals,
}: Readonly<{
  toolCallId: string;
  drafts: FlashcardFormValues[];
  leftOut: ReadonlySet<number>;
  busy: boolean;
  proposals: FlashcardProposalControls;
}>) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<number | null>(null);
  const { folders, foldersLoading, handleCreateFolder } =
    useCreateInlineFolderPicker({
      open: true,
      loadFoldersOnOpen: true,
      onFolderCreated: (folderId) => moveAll(folderId),
    });
  const drafts = proposed.map((draft) => withListedFolder(draft, folders));
  const batch = useDraftedCardSave({
    drafts,
    leftOut,
    // A send waits for the save, so the model hears what was created.
    save: (cards) =>
      proposals.saving(
        createFlashcards({ cards }).then(async (result) => {
          if (result.success) await proposals.finish(toolCallId, true);
          return result;
        }),
      ),
    // Folder views include flashcard views; refresh them for a new folder.
    onSaved: (cards) =>
      cards.some((card) => pendingNewFolderPath(card))
        ? invalidateFolderViews(queryClient)
        : invalidateFlashcardViews(queryClient),
  });
  const disabled = busy || batch.saving;
  const folder = sharedFolder(drafts);

  // Picking a folder moves every card; Edit can still move one.
  function moveAll(folderId: string) {
    proposals.update(toolCallId, (review) => ({
      drafts: review.drafts.map((draft) =>
        adoptSavedFolder(draft, { folderId }),
      ),
    }));
  }

  return (
    <section
      aria-label="Proposed flashcards"
      className="rounded-lg border bg-background"
    >
      <div className="px-3 pt-3">
        <FolderSelect
          loading={foldersLoading}
          id={`${toolCallId}-folder`}
          label="Folder"
          value={folder?.folderId || null}
          newFolderPath={folder ? pendingNewFolderPath(folder) : undefined}
          onChange={(folderId) => moveAll(folderId ?? "")}
          folders={folders}
          onCreateFolder={handleCreateFolder}
          disabled={disabled}
        />
      </div>
      <DraftedCardList
        drafts={drafts}
        leftOut={leftOut}
        onKeepChange={(index, keep) =>
          proposals.update(toolCallId, (review) => ({
            leftOut: withRowKept(review.leftOut, index, keep),
          }))
        }
        onEdit={setEditing}
        errors={batch.errors}
        disabled={disabled}
        className="mt-3 border-y *:px-3"
      />
      <DraftedCardsError error={batch.error} className="px-3 pt-2" />
      <div className="flex items-center justify-end gap-2 p-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => void proposals.finish(toolCallId, false)}
        >
          Dismiss
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={disabled || batch.kept === 0}
          aria-busy={batch.saving || undefined}
          onClick={() => void batch.createChosen()}
        >
          <AsyncButtonContent
            pending={batch.saving}
            idleLabel={batch.createLabel}
          />
        </Button>
      </div>
      <LazyCreateFlashcardDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        {...(editing === null
          ? {}
          : draftEditorProps(drafts, editing, (next) => {
              proposals.update(toolCallId, () => ({ drafts: next }));
              setEditing(null);
            }))}
      />
    </section>
  );
}

// The header names the batch's folder only while every card is in it, so a
// card moved alone through Edit is not hidden behind the others' folder.
function sharedFolder(
  drafts: readonly FlashcardFormValues[],
): FlashcardFormValues | undefined {
  const [first, ...rest] = drafts;
  if (!first) return undefined;
  const path = pendingNewFolderPath(first);
  return rest.every(
    (draft) =>
      draft.folderId === first.folderId && pendingNewFolderPath(draft) === path,
  )
    ? first
    : undefined;
}

// A proposed path matching a listed folder is that folder; the server
// resolves an existing path the same way when it saves.
function withListedFolder(
  draft: FlashcardFormValues,
  folders: readonly FolderOption[],
): FlashcardFormValues {
  const path = pendingNewFolderPath(draft);
  const listed = path ? findFolderByPath(folders, path) : undefined;
  return listed ? adoptSavedFolder(draft, { folderId: listed.id }) : draft;
}
