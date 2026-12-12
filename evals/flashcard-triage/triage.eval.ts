import { expect, vi } from "vitest";
import {
  type FlashcardTriageResult,
  suggestionCards,
  type TriageCard,
  type TriageSuggestion,
} from "@/features/flashcard-triage/contract";
import type { FlashcardTriageBatch } from "@/features/flashcard-triage/queries";
import { streamFlashcardTriageForUser } from "@/features/flashcard-triage/service";
import { readReply } from "../read-reply";
import { type EvalCase, runEvals } from "../run-evals";

const batches = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/features/flashcard-triage/queries", () => ({
  getFlashcardTriageBatchForUser: async () => batches.current,
}));

function card(id: string, frontText: string, backText: string): TriageCard {
  return {
    id,
    frontText,
    backText,
    folderId: "folder-1",
    folderPath: "Biology::Cells",
    lapseCount: 0,
    speakFront: false,
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

interface TriageEvalCase extends EvalCase<FlashcardTriageResult> {
  batch: FlashcardTriageBatch;
}

const cardIds = (suggestion: TriageSuggestion) =>
  suggestionCards(suggestion).map((each) => each.id);

runEvals<TriageEvalCase, FlashcardTriageResult>(
  "flashcard-triage",
  [
    {
      name: "duplicates are merged and a sound card is left alone",
      batch: {
        cards: [
          card("atp-1", "What does mitochondria produce for the cell?", "ATP"),
          card("atp-2", "Which molecule do mitochondria make?", "ATP"),
          card(
            "osmosis",
            "What is osmosis?",
            "The movement of water across a semipermeable membrane toward the higher solute concentration.",
          ),
        ],
        candidates: [],
      },
      check: (result) => {
        const merge = result.suggestions.find(
          (suggestion) => suggestion.kind === "merge",
        );
        expect(merge && cardIds(merge).sort()).toEqual(["atp-1", "atp-2"]);
        expect(result.suggestions.flatMap(cardIds)).not.toContain("osmosis");
      },
    },
  ],
  async (evalCase) => {
    batches.current = evalCase.batch;
    const result = await streamFlashcardTriageForUser({
      userId: "eval-user",
      request: { cardIds: evalCase.batch.cards.map((each) => each.id) },
    });
    if (!result.success) throw new Error(result.errorCode);
    const reply = await readReply(result.response);
    const report = reply.tools.find((call) => call.output !== undefined);
    if (!report) throw new Error("Triage reported nothing");
    return report.output as FlashcardTriageResult;
  },
);
