/**
 * Real-model checks of behavior only prompts and tool contracts enforce. Each
 * trial is one paid model call, so keep one or two cases per rule in
 * docs/behavior-contracts.md: the basics a reply must get right, not its style.
 * Check with code what a good reply contains as well as what it must avoid,
 * loosely enough to survive model changes, and read a sample of the transcripts
 * in evals/transcripts/, not only the pass count.
 */

import { describe, it } from "vitest";
import { DEFAULT_AI_MODEL } from "@/lib/ai/config";
import { appendTranscript, readTrialCount } from "./transcripts";
import { takeModelUsage } from "./usage-recorder";

export interface EvalCase<Result> {
  name: string;
  /**
   * A behavior still being worked toward, scored in the run summary without failing
   * the run. Cases without it are regressions, expected to pass nearly always.
   */
  capability?: boolean;
  check: (result: Result) => void;
}

/**
 * Declare one test per case and trial, since replies vary between runs, and
 * append each outcome to the area's transcript.
 * @example runEvals("quizzes", cases, (evalCase) => generate(evalCase));
 */
export function runEvals<Case extends EvalCase<Result>, Result>(
  area: string,
  cases: Case[],
  run: (evalCase: Case) => Promise<Result>,
): void {
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_AI_MODEL;
  const trials = Array.from({ length: readTrialCount() }, (_, index) => index);
  const runs = cases.flatMap((evalCase) =>
    trials.map((trial) => ({ evalCase, trial: trial + 1 })),
  );

  describe(`${area} on ${model}`, () => {
    it.each(runs)(
      "$evalCase.name (trial $trial)",
      async ({ evalCase, trial }) => {
        let result: Result | null = null;
        let failure: unknown = null;
        try {
          result = await run(evalCase);
          evalCase.check(result);
        } catch (error) {
          failure = error;
        }
        appendTranscript(area, {
          runId: process.env.EVAL_RUN_ID ?? "",
          at: new Date().toISOString(),
          model,
          commit: process.env.EVAL_COMMIT ?? "",
          dirty: process.env.EVAL_DIRTY === "true",
          area,
          case: evalCase.name,
          trial,
          capability: evalCase.capability === true,
          passed: failure === null,
          failure: failure === null ? null : String(failure),
          usage: takeModelUsage(),
          result,
        });
        if (failure instanceof Error)
          failure.message += `\nResult: ${JSON.stringify(result)}`;
        if (failure !== null && !evalCase.capability) throw failure;
      },
    );
  });
}
