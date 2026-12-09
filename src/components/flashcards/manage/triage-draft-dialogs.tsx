"use client";

import { LazyCreateFlashcardDialog as CreateFlashcardDialog } from "@/components/flashcards/dialogs/lazy-create-flashcard-dialog";
import { getCreateFlashcardFormValues } from "@/components/flashcards/dialogs/use-create-flashcard-form";
import { TriageSplitDialog } from "@/components/flashcards/manage/triage-split-dialog";
import type { FlashcardTriage } from "@/components/flashcards/manage/use-flashcard-triage";
import {
  type DraftedSuggestion,
  suggestionCards,
  triageDraft,
} from "@/features/flashcard-triage/contract";
import type { FlashcardFormValues } from "@/features/flashcards/validation";

type RewriteSuggestion = Extract<DraftedSuggestion, { kind: "rewrite" }>;

/**
 * The drafted cards under review: a merge or a one-card rewrite opens in the
 * editor; a split lists its cards, and `editing` is the one open in the
 * editor, which returns to the list once saved or closed.
 */
export type TriageDrafting =
  | { kind: "single"; suggestion: DraftedSuggestion }
  | {
      kind: "split";
      rewrite: RewriteSuggestion;
      drafts: FlashcardFormValues[];
      editing?: number;
    };

/**
 * Start reviewing a suggestion's drafted cards, each in the folder of the
 * card it replaces.
 *
 * @example
 * setDrafting(startDrafting(suggestion));
 */
export function startDrafting(suggestion: DraftedSuggestion): TriageDrafting {
  if (suggestion.kind === "merge" || suggestion.drafts.length === 1) {
    return { kind: "single", suggestion };
  }
  return {
    kind: "split",
    rewrite: suggestion,
    drafts: suggestion.drafts.map((_, index) =>
      getCreateFlashcardFormValues(
        suggestion.card.folderId,
        triageDraft(suggestion, index),
      ),
    ),
  };
}

const mergeLabels = (count: number) => ({
  idle: `Merge ${count} cards`,
  pending: "Merging…",
  saved: "Merged",
});

const saveLabels = { idle: "Save", pending: "Saving…", saved: "Saved" };

/**
 * Review of a triage suggestion's drafted cards: the card editor for a merge
 * or a one-card rewrite, and the split list for a rewrite into several
 * cards. Each saves in one write, then the suggestion is done.
 *
 * @example
 * <TriageDraftDialogs drafting={drafting} onDraftingChange={setDrafting} triage={triage} />
 */
export function TriageDraftDialogs({
  drafting,
  onDraftingChange,
  triage,
  onSaved,
}: Readonly<{
  drafting: TriageDrafting | null;
  onDraftingChange: (drafting: TriageDrafting | null) => void;
  triage: FlashcardTriage;
  onSaved: () => void;
}>) {
  const split = drafting?.kind === "split" ? drafting : undefined;
  const editing = split?.editing;
  const single = drafting?.kind === "single" ? drafting.suggestion : undefined;
  // A split stays mounted while one of its drafts is in the editor, so the
  // cards left out survive the round trip.
  const backToSplit = () =>
    onDraftingChange(split ? { ...split, editing: undefined } : null);

  return (
    <>
      <CreateFlashcardDialog
        open={Boolean(single) || editing !== undefined}
        onOpenChange={(open) => {
          if (!open) backToSplit();
        }}
        onCreated={() => {
          onSaved();
          onDraftingChange(null);
        }}
        {...(split && editing !== undefined
          ? editorForSplitDraft(split, editing, onDraftingChange)
          : single
            ? editorForSuggestion(single, triage)
            : {})}
      />
      {split ? (
        <TriageSplitDialog
          key={split.rewrite.card.id}
          rewrite={split.rewrite}
          drafts={split.drafts}
          open={editing === undefined}
          onOpenChange={(open) => {
            if (!open) onDraftingChange(null);
          }}
          onEdit={(index) => onDraftingChange({ ...split, editing: index })}
          onSave={(cards) => triage.saveRewrite(split.rewrite.card.id, cards)}
          onSaved={() => {
            onSaved();
            onDraftingChange(null);
          }}
        />
      ) : null}
    </>
  );
}

// A merge or one-card rewrite saves for real; the old cards it replaces are
// left out of the similar-card hint.
function editorForSuggestion(
  suggestion: DraftedSuggestion,
  triage: FlashcardTriage,
) {
  const replaced = suggestionCards(suggestion);
  return {
    folderId: replaced[0]?.folderId,
    draft: triageDraft(suggestion),
    replaces: replaced.map((card) => card.id),
    ...(suggestion.kind === "merge"
      ? {
          title: "Merge duplicates",
          submitLabels: mergeLabels(replaced.length),
          save: (values: FlashcardFormValues) =>
            triage.saveMerge(suggestion, values),
        }
      : {
          title: "Rewrite flashcard",
          save: async (values: FlashcardFormValues) => {
            const result = await triage.saveRewrite(suggestion.card.id, [
              values,
            ]);
            return result.success
              ? { success: true as const, flashcard: result.flashcards[0] }
              : result;
          },
        }),
  };
}

// A split's draft is only edited here: the list creates every card at once.
function editorForSplitDraft(
  split: Extract<TriageDrafting, { kind: "split" }>,
  index: number,
  onDraftingChange: (drafting: TriageDrafting) => void,
) {
  const draft = split.drafts[index];
  return {
    folderId: draft?.folderId,
    draft,
    replaces: [split.rewrite.card.id],
    title: `Edit card ${index + 1} of ${split.drafts.length}`,
    submitLabels: saveLabels,
    save: async (values: FlashcardFormValues) => {
      onDraftingChange({
        ...split,
        editing: undefined,
        drafts: split.drafts.map((current, i) =>
          i === index ? values : current,
        ),
      });
      return { success: true as const };
    },
  };
}
