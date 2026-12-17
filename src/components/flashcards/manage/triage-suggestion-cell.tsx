"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { DuplicateBlockPosition } from "@/components/flashcards/manage/triage-rows";
import type {
  FlashcardTriage,
  TriageEntry,
} from "@/components/flashcards/manage/use-flashcard-triage";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Button } from "@/components/ui/button";
import {
  suggestionCards,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import { getStatusToneClasses, type StatusTone } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

// The table reads triage through context, so the manager needn't thread it
// through the table's props.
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

// Duplicate block rows share a tint and a left accent, with no rule between
// them, so the group reads as one.
const blockClassName =
  "bg-muted/40 [&_td:first-child]:shadow-[inset_2px_0_0_var(--intent-info-fill)]";

/**
 * Triage for manage rows: each duplicate block's rows grouped by class, and
 * under a row, one line with the suggestion, why, and the choice. A
 * duplicate block's last row holds its decision, which opens the merged card
 * drafted for it.
 *
 * @example
 * const triageRow = useTriageRows();
 * <ManagerDataTable getRowClassName={(row) => triageRow.className(row.id)} getRowDetail={(row) => triageRow.detail(row.id)} />
 */
export function useTriageRows(): {
  className: (cardId: string) => string;
  detail: (cardId: string) => ReactNode | null;
} {
  const context = useContext(TriageContext);

  // Where a card sits in a duplicate block, if it is in one. A duplicate
  // whose group has no other row on the page is a block of one.
  function blockPosition(cardId: string): DuplicateBlockPosition | undefined {
    if (context?.triage.suggestionFor(cardId)?.suggestion.kind !== "merge") {
      return undefined;
    }
    return context.blockPositions.get(cardId) ?? "last";
  }

  return {
    className: (cardId) => {
      const block = blockPosition(cardId);
      if (!block) return "";
      return cn(blockClassName, block === "inner" && "border-b-0");
    },
    detail: (cardId) => {
      const entry = context?.triage.suggestionFor(cardId);
      if (!context || !entry || blockPosition(cardId) === "inner") return null;
      const { triage } = context;
      const { suggestion } = entry;
      return (
        <DecisionLine
          entry={entry}
          {...decisionLine(suggestion)}
          onDismiss={() => triage.dismiss(entry)}
          onAccept={() =>
            suggestion.kind === "archive"
              ? void triage.archive(entry)
              : triage.openDraft(entry)
          }
        />
      );
    },
  };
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
      const detail = `Better as: ${suggestion.concept}`;
      return {
        // A badly formulated card, or a low-value form of an idea worth a card.
        label: "Rewrite",
        detail,
        title: `${suggestion.reason}\n${detail}`,
        // Drafts the new card or cards; the old one is archived once they are
        // saved.
        acceptLabel: "Rewrite",
      };
    }
  }
}

function DecisionLine({
  entry,
  label,
  detail,
  title,
  acceptLabel,
  onDismiss,
  onAccept,
}: Readonly<{
  entry: TriageEntry;
  label: string;
  detail: string;
  title: string;
  acceptLabel: string;
  onDismiss: () => void;
  onAccept: () => void;
}>) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-xs">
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
          disabled={entry.saving || entry.opening}
          aria-busy={entry.saving || entry.opening || undefined}
          onClick={onAccept}
        >
          <AsyncButtonContent
            pending={entry.saving || entry.opening}
            idleLabel={acceptLabel}
          />
        </Button>
      </div>
    </div>
  );
}
