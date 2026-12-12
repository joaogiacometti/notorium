import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { formatRunSummary, readRunEntries } from "./transcripts";

/**
 * Vitest global setup: tag the run's transcripts with its id and code version, then report its scores in the
 * console and, in CI, on the workflow run's summary page.
 */
export function setup(): () => void {
  const runId = new Date().toISOString();
  process.env.EVAL_RUN_ID = runId;
  // Uncommitted prompt edits are the usual thing being evaluated, so a commit
  // alone would not identify the code a result came from.
  const git = (...args: string[]) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  process.env.EVAL_COMMIT = git("rev-parse", "--short", "HEAD");
  process.env.EVAL_DIRTY = String(git("status", "--porcelain") !== "");

  return () => {
    const summary = formatRunSummary(readRunEntries(runId));
    if (!summary) return;
    console.log(summary);
    const ciSummary = process.env.GITHUB_STEP_SUMMARY;
    if (ciSummary) appendFileSync(ciSummary, `${summary}\n`);
  };
}
