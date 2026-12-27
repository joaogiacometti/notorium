"use client";

import { useState } from "react";
import { SimilarFlashcardsHint } from "@/components/flashcards/dialogs/similar-flashcards-notice";
import { FlashcardFace } from "@/components/flashcards/shared/flashcard-face";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { TiptapRenderer } from "@/components/shared/tiptap-renderer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FLASHCARD_SIDES } from "@/features/flashcards/card-type";
import type {
  CreateFlashcardsResult,
  FlashcardBatchFailure,
} from "@/features/flashcards/types";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { documentText } from "@/lib/editor/document";
import {
  actionError,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface DraftedCardListProps {
  /** The drafts as the user left them; Edit changes one. */
  drafts: readonly FlashcardFormValues[];
  leftOut: ReadonlySet<number>;
  onKeepChange: (index: number, keep: boolean) => void;
  /** Open one draft in the full editor. */
  onEdit: (index: number) => void;
  /** Why a row's card could not be created, by row. */
  errors: ReadonlyMap<number, string>;
  disabled: boolean;
  /** Cards the drafts replace: similar by design, so not hinted. */
  replaces?: readonly string[];
  /** Spacing for the list's surroundings, such as row padding. */
  className?: string;
}

/**
 * Cards the AI drafted, under review before they are created together: each
 * is kept or left out, opens in the full editor with Edit, and says when a
 * card with a similar front already exists.
 *
 * @example
 * <DraftedCardList drafts={drafts} leftOut={leftOut} onKeepChange={toggle} onEdit={edit} errors={errors} disabled={saving} />
 */
export function DraftedCardList({
  drafts,
  leftOut,
  onKeepChange,
  onEdit,
  errors,
  disabled,
  replaces,
  className,
}: Readonly<DraftedCardListProps>) {
  const dangerText = getStatusToneClasses("danger").text;
  return (
    <ul className={cn("divide-y", className)}>
      {drafts.map((draft, index) => {
        const rowError = errors.get(index);
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: drafts keep their order while under review
            key={index}
            className="flex items-start gap-3 py-3"
          >
            <div className="mt-2.5 flex size-5 shrink-0 items-center justify-center">
              <Checkbox
                aria-label={`Keep card ${index + 1}`}
                checked={!leftOut.has(index)}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onKeepChange(index, checked === true)
                }
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="overflow-hidden rounded-md border">
                <FlashcardFace
                  type={draft.type}
                  side="front"
                  className={faceClassName}
                  action={
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={disabled}
                      aria-label={`Edit card ${index + 1}`}
                      onClick={() => onEdit(index)}
                    >
                      <CONCEPT_ICONS.edit aria-hidden />
                      Edit
                    </Button>
                  }
                >
                  <TiptapRenderer
                    content={draft.front}
                    className="text-sm font-medium"
                  />
                </FlashcardFace>
                {FLASHCARD_SIDES[draft.type].includes("back") ? (
                  <FlashcardFace
                    type={draft.type}
                    side="back"
                    className={faceClassName}
                  >
                    <TiptapRenderer
                      content={draft.back}
                      className="text-sm text-muted-foreground"
                    />
                  </FlashcardFace>
                ) : null}
              </div>
              {rowError ? (
                <p className={cn("text-xs", dangerText)}>{rowError}</p>
              ) : null}
              <SimilarFlashcardsHint
                frontText={documentText(draft.front).trim()}
                exclude={replaces}
                size="xs"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The rows still kept, in order, as the batch to create.
 *
 * @example
 * keptRows(3, new Set([1])); // [0, 2]
 */
export function keptRows(
  count: number,
  leftOut: ReadonlySet<number>,
): number[] {
  return Array.from({ length: count }, (_, index) => index).filter(
    (index) => !leftOut.has(index),
  );
}

/**
 * The left-out rows after the user keeps or leaves out one.
 *
 * @example
 * withRowKept(new Set([1]), 1, true); // Set {}
 */
export function withRowKept(
  leftOut: ReadonlySet<number>,
  index: number,
  keep: boolean,
): ReadonlySet<number> {
  const next = new Set(leftOut);
  if (keep) next.delete(index);
  else next.add(index);
  return next;
}

/**
 * Row errors for a batch that could not be created: the failures name
 * positions among the cards sent, mapped back to the rows they came from.
 *
 * @example
 * draftRowErrors(failure, [0, 2]); // Map { 2 => "A card with this front already exists." }
 */
export function draftRowErrors(
  failure: FlashcardBatchFailure,
  sentRows: readonly number[],
): Map<number, string> {
  return new Map(
    (failure.failedDrafts ?? []).flatMap(({ index, error }) => {
      const row = sentRows[index];
      return row === undefined
        ? []
        : [[row, resolveActionErrorMessage(error)] as const];
    }),
  );
}

/**
 * Saving a drafted-card list: the kept rows go out in one write. When it
 * fails, each row that could not be created says why, or `error` does for
 * the whole batch.
 *
 * @example
 * const batch = useDraftedCardSave({ drafts, leftOut, save, onSaved });
 */
export function useDraftedCardSave({
  drafts,
  leftOut,
  save,
  onSaved,
}: Readonly<{
  drafts: readonly FlashcardFormValues[];
  leftOut: ReadonlySet<number>;
  save: (cards: FlashcardFormValues[]) => Promise<CreateFlashcardsResult>;
  onSaved: (cards: FlashcardFormValues[]) => Promise<void> | void;
}>) {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<ReadonlyMap<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const chosen = keptRows(drafts.length, leftOut);

  async function createChosen() {
    setSaving(true);
    setErrors(new Map());
    setError(null);
    const cards = chosen.flatMap((index) => drafts[index] ?? []);
    const result = await save(cards).catch(() => actionError("common.generic"));
    setSaving(false);
    if (result.success) {
      await onSaved(cards);
      return;
    }
    const rows = draftRowErrors(result, chosen);
    if (rows.size === 0) setError(resolveActionErrorMessage(result));
    else setErrors(rows);
  }

  return {
    saving,
    errors,
    error,
    createChosen,
    kept: chosen.length,
    createLabel: `Create ${chosen.length} ${chosen.length === 1 ? "card" : "cards"}`,
  };
}

/**
 * Why a drafted-card list could not be created, when no row says.
 *
 * @example
 * <DraftedCardsError error={batch.error} />
 */
export function DraftedCardsError({
  error,
  className,
}: Readonly<{ error: string | null; className?: string }>) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className={cn("text-sm", getStatusToneClasses("danger").text, className)}
    >
      {error}
    </p>
  );
}

const saveLabels = { idle: "Save", saved: "Saved" };

// Review-card faces, compact enough for a chat sidebar or a dialog list.
const faceClassName = "gap-1 px-3 py-2 sm:px-3 sm:py-2";

/**
 * Create-dialog props that edit one drafted card in place: saving replaces
 * the draft, since the list creates every kept card at once.
 *
 * @example
 * <CreateFlashcardDialog {...draftEditorProps(drafts, 1, setDrafts)} open onOpenChange={close} />
 */
export function draftEditorProps(
  drafts: readonly FlashcardFormValues[],
  index: number,
  onReplace: (drafts: FlashcardFormValues[]) => void,
  replaces?: readonly string[],
) {
  const draft = drafts[index];
  return {
    folderId: draft?.folderId || undefined,
    draft,
    replaces,
    title: `Edit card ${index + 1} of ${drafts.length}`,
    submitLabels: saveLabels,
    save: async (values: FlashcardFormValues) => {
      onReplace(
        drafts.map((current, row) => (row === index ? values : current)),
      );
      return { success: true as const };
    },
  };
}
