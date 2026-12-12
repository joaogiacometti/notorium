import { vi } from "vitest";

/**
 * Lets on-demand imports and the work queued after them finish. A fixed sleep
 * alone races modules the code loads lazily when the suite runs under load.
 *
 * @example await act(async () => { button.click(); await settleAsyncWork(); });
 */
export async function settleAsyncWork(ms = 20): Promise<void> {
  for (let round = 0; round < 2; round++) {
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}
