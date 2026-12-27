import type { TriageEntry } from "@/components/flashcards/manage/use-flashcard-triage";
import {
  suggestionCards,
  type TriageCard,
} from "@/features/flashcard-triage/contract";
import type { FlashcardManageItem } from "@/features/flashcards/types";
import { documentFromJSON } from "@/lib/editor/document";

/** Where a row sits in its duplicate block; the last row holds the decision. */
export type DuplicateBlockPosition = "inner" | "last";

/**
 * The rows the list shows during triage. While any of the page's cards has a
 * suggestion, only those cards show, and each duplicate group is gathered
 * into one block, at the place of its first row on the page. Group members
 * from other pages or folders join the block as rows built from triage's copy
 * of the card. With no suggestions, the page shows as it is.
 *
 * @example
 * const { rows, positions } = arrangeDuplicateBlocks(flashcards, triage.suggestionFor);
 */
export function arrangeDuplicateBlocks(
  pageRows: FlashcardManageItem[],
  suggestionFor: (cardId: string) => TriageEntry | undefined,
): {
  rows: FlashcardManageItem[];
  positions: Map<string, DuplicateBlockPosition>;
  /** Whether the rows are the page's suggestions rather than the page. */
  triaging: boolean;
} {
  const byId = new Map(pageRows.map((row) => [row.id, row]));
  const placed = new Set<string>();
  const rows: FlashcardManageItem[] = [];
  const positions = new Map<string, DuplicateBlockPosition>();

  const triaging = pageRows.some((row) => suggestionFor(row.id));
  for (const row of pageRows) {
    if (placed.has(row.id)) continue;
    const suggestion = suggestionFor(row.id)?.suggestion;
    if (suggestion?.kind !== "merge") {
      placed.add(row.id);
      if (suggestion || !triaging) rows.push(row);
      continue;
    }
    const members = suggestionCards(suggestion);
    members.forEach((card, index) => {
      placed.add(card.id);
      rows.push(byId.get(card.id) ?? rowFromTriageCard(card));
      positions.set(card.id, index === members.length - 1 ? "last" : "inner");
    });
  }

  return { rows, positions, triaging };
}

// Built once per triage card, so a memoized row does not re-render (and
// re-parse its front) whenever an unrelated suggestion changes.
const builtRows = new WeakMap<TriageCard, FlashcardManageItem>();

function rowFromTriageCard(card: TriageCard): FlashcardManageItem {
  const built = builtRows.get(card) ?? buildRow(card);
  builtRows.set(card, built);
  return built;
}

function buildRow(card: TriageCard): FlashcardManageItem {
  return {
    id: card.id,
    folderId: card.folderId,
    // Triage only suggests changes to basic cards.
    type: "basic",
    front: documentFromJSON({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: card.frontText }],
        },
      ],
    }),
    folderName: card.folderPath,
    folderPath: card.folderPath,
    // Not shown in the manage table; triage only reads active cards.
    updatedAt: new Date(0),
    studyLaterAt: null,
    archivedAt: null,
    lapseCount: card.lapseCount,
  };
}
