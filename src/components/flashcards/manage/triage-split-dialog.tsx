"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import { TiptapRenderer } from "@/components/shared/tiptap-renderer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  ReplaceFlashcardResult,
  TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { invalidateFlashcardViews } from "@/lib/client-cache/invalidation";
import {
  actionError,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface TriageSplitDialogProps {
  rewrite: Extract<TriageSuggestion, { kind: "rewrite" }>;
  /** The drafted cards as the user left them; Edit changes one. */
  drafts: readonly FlashcardFormValues[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Open one draft in the full editor; saving it updates `drafts`. */
  onEdit: (index: number) => void;
  /** Create the kept drafts and archive the old card, in one write. */
  onSave: (cards: FlashcardFormValues[]) => Promise<ReplaceFlashcardResult>;
  onSaved: () => void;
}

/**
 * Review of a rewrite that splits one card into several: every drafted card
 * at once, each kept or left out, then created together while the old card
 * is archived. A draft that needs changes opens in the full editor. If any
 * card cannot be created, nothing is saved and its row says why.
 *
 * @example
 * <TriageSplitDialog rewrite={rewrite} drafts={drafts} open ... />
 */
export function TriageSplitDialog({
  rewrite,
  drafts,
  open,
  onOpenChange,
  onEdit,
  onSave,
  onSaved,
}: Readonly<TriageSplitDialogProps>) {
  const queryClient = useQueryClient();
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set());
  const [errors, setErrors] = useState<ReadonlyMap<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const chosen = drafts
    .map((_, index) => index)
    .filter((index) => !leftOut.has(index));

  function toggle(index: number, keep: boolean) {
    setLeftOut((current) => {
      const next = new Set(current);
      if (keep) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function createChosen() {
    setSaving(true);
    setErrors(new Map());
    setError(null);
    const result = await onSave(
      chosen.flatMap((index) => drafts[index] ?? []),
    ).catch(() => actionError("common.generic"));
    if (result.success) {
      await invalidateFlashcardViews(queryClient);
      setSaving(false);
      onSaved();
      return;
    }
    setSaving(false);
    const failed = "failedDrafts" in result ? result.failedDrafts : undefined;
    if (!failed?.length) {
      setError(resolveActionErrorMessage(result));
      return;
    }
    // Failures name positions among the cards sent: map them back to rows.
    setErrors(
      new Map(
        failed.flatMap(({ index, error }) => {
          const row = chosen[index];
          return row === undefined
            ? []
            : [[row, resolveActionErrorMessage(error)] as const];
        }),
      ),
    );
  }

  const dangerText = getStatusToneClasses("danger").text;

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="flex max-h-[90svh] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{`Split into ${drafts.length} cards`}</DialogTitle>
          <DialogDescription>
            {`Replaces “${rewrite.card.frontText}” in ${rewrite.card.folderPath}, which is archived when they're created.`}
          </DialogDescription>
        </DialogHeader>
        {/* `contents` keeps the list and footer in the dialog's own layout. */}
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            void createChosen();
          }}
        >
          <ul className="-mx-6 min-h-0 flex-1 divide-y overflow-y-auto border-y">
            {drafts.map((draft, index) => {
              const rowError = errors.get(index);
              return (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: drafts are fixed while the dialog is open
                  key={index}
                  className="flex items-start gap-3 px-6 py-3"
                >
                  <div className="flex size-5 shrink-0 items-center justify-center pt-0.5">
                    <Checkbox
                      aria-label="Keep this card"
                      checked={!leftOut.has(index)}
                      disabled={saving}
                      onCheckedChange={(checked) =>
                        toggle(index, checked === true)
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <TiptapRenderer
                      content={draft.front}
                      className="text-sm font-medium"
                    />
                    <TiptapRenderer
                      content={draft.back}
                      className="text-sm text-muted-foreground"
                    />
                    {rowError ? (
                      <p className={cn("text-xs", dangerText)}>{rowError}</p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={saving}
                    onClick={() => onEdit(index)}
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                </li>
              );
            })}
          </ul>
          {error ? (
            <p role="alert" className={cn("text-sm", dangerText)}>
              {error}
            </p>
          ) : null}
          <FormDialogFooter
            pending={saving}
            idleLabel={`Create ${chosen.length} ${chosen.length === 1 ? "card" : "cards"}`}
            pendingLabel="Creating…"
            disabled={chosen.length === 0}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
