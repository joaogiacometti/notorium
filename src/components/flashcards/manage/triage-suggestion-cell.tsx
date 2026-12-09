"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { DuplicateBlockPosition } from "@/components/flashcards/manage/triage-rows";
import type {
  FlashcardTriage,
  TriageEntry,
} from "@/components/flashcards/manage/use-flashcard-triage";
import { Button } from "@/components/ui/button";
import {
  suggestionCards,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import { getStatusToneClasses, type StatusTone } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

// Rows read triage through context rather than column props: a new column
// cell function would remount every front cell and rerun its KaTeX.
const TriageContext = createContext<{
  triage: FlashcardTriage;
  blockPositions: Map<string, DuplicateBlockPosition>;
} | null>(null);

export function TriageProvider({
  triage,
  blockPositions,
  children,
}: Readonly<{
  triage: FlashcardTriage;
  /** Each duplicate block row's place, from `arrangeDuplicateBlocks`. */
  blockPositions: Map<string, DuplicateBlockPosition>;
  children: ReactNode;
}>) {
  return (
    <TriageContext value={{ triage, blockPositions }}>{children}</TriageContext>
  );
}

const tones: Record<TriageSuggestion["kind"], StatusTone> = {
  merge: "info",
  archive: "warning",
  rewrite: "warning",
};

/**
 * Triage under a manage row's front: one line with the suggestion, why, and
 * the choice. Duplicate groups sit together as a block, and its last row
 * holds the decision, which opens the merged card the assistant drafted.
 *
 * @example
 * <RowTriageSuggestion cardId={row.id} />
 */
export function RowTriageSuggestion({ cardId }: Readonly<{ cardId: string }>) {
  const context = useContext(TriageContext);
  const entry = context?.triage.suggestionFor(cardId);
  if (!context || !entry) return null;
  const { triage } = context;
  const { suggestion } = entry;

  // Only a duplicate block's last row holds the decision; the others just
  // mark their row as part of the block.
  const block =
    suggestion.kind === "merge"
      ? (context.blockPositions.get(cardId) ?? "last")
      : undefined;
  if (block === "inner") return <span data-triage-block="inner" hidden />;

  const line = decisionLine(suggestion);
  return (
    <DecisionLine
      entry={entry}
      block={block}
      {...line}
      onDismiss={() => triage.dismiss(entry)}
      onAccept={() =>
        suggestion.kind === "archive"
          ? void triage.archive(entry)
          : triage.openDraft(suggestion)
      }
    />
  );
}

// What the line says for each kind of suggestion. A rewrite shows the idea
// the new card asks, with the reason on hover.
function decisionLine(suggestion: TriageSuggestion): {
  label: string;
  detail: string;
  title: string;
  acceptLabel: string;
} {
  switch (suggestion.kind) {
    case "merge":
      return {
        label: "Duplicate",
        detail: suggestion.reason,
        title: suggestion.reason,
        acceptLabel: `Merge ${suggestionCards(suggestion).length} cards`,
      };
    case "archive":
      return {
        label: "Low value",
        detail: suggestion.reason,
        title: suggestion.reason,
        acceptLabel: "Archive",
      };
    case "rewrite": {
      const split = suggestion.drafts.length > 1;
      const detail = split
        ? `Split into ${suggestion.drafts.length} cards: ${suggestion.concept}`
        : `Better as: ${suggestion.concept}`;
      return {
        // A badly formulated card, or a low-value form of an idea worth a card.
        label: "Rewrite",
        detail,
        title: `${suggestion.reason}\n${detail}`,
        // Opens the drafted cards; the old one is archived once they are saved.
        acceptLabel: split ? "Split" : "Rewrite",
      };
    }
  }
}

function DecisionLine({
  entry,
  block,
  label,
  detail,
  title,
  acceptLabel,
  onDismiss,
  onAccept,
}: Readonly<{
  entry: TriageEntry;
  block?: DuplicateBlockPosition;
  label: string;
  detail: string;
  title: string;
  acceptLabel: string;
  onDismiss: () => void;
  onAccept: () => void;
}>) {
  return (
    <div
      data-triage-suggestion
      data-triage-block={block}
      className="mt-1 flex min-w-0 items-center gap-2 pr-6 text-xs"
    >
      <span
        className={cn(
          "shrink-0 font-medium",
          getStatusToneClasses(tones[entry.suggestion.kind]).text,
        )}
      >
        {label}
      </span>
      <span
        className="min-w-0 flex-1 truncate text-muted-foreground"
        title={title}
      >
        {detail}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={entry.saving}
          onClick={onDismiss}
        >
          Dismiss
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={entry.saving}
          onClick={onAccept}
        >
          {acceptLabel}
        </Button>
      </div>
    </div>
  );
}
