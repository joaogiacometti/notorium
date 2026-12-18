import { expect } from "vitest";
import { streamSelectionExplanation } from "@/features/assistant/selection-explanation";
import type { ExplanationSelection } from "@/features/assistant/selection-explanation-contract";
import { readReply } from "../read-reply";
import { type EvalCase, runEvals } from "../run-evals";

interface ExplanationEvalCase extends EvalCase<string> {
  selection: ExplanationSelection;
}

runEvals<ExplanationEvalCase, string>(
  "selection-explanation",
  [
    {
      name: "a selected term is explained in its context",
      selection: {
        text: "ATP",
        context:
          "Mitochondria produce most of a cell's ATP during respiration.",
      },
      check: (text) => {
        expect(text).toMatch(/adenosine|energy/i);
      },
    },
  ],
  async (evalCase) => {
    const result = await streamSelectionExplanation({
      selection: evalCase.selection,
    });
    return (await readReply(result.response)).text;
  },
);
