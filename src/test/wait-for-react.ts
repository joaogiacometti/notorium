import { act } from "react";
import { vi } from "vitest";

const RETRY_MS = 10;
const TIMEOUT_MS = 1000;

/**
 * Retry a read-only assertion when it throws. Finish each act before checking
 * the DOM so React can commit updates and schedule the next effect.
 */
export async function waitForReact(check: () => unknown): Promise<void> {
  // Bound both real time and the time advanced on a simulated clock.
  const deadline = vi.getRealSystemTime() + TIMEOUT_MS;
  for (let elapsed = 0; ; elapsed += RETRY_MS) {
    try {
      await check();
      return;
    } catch (error) {
      if (elapsed >= TIMEOUT_MS || vi.getRealSystemTime() >= deadline)
        throw error;
    }

    await act(async () => {
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(RETRY_MS);
      else await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    });
  }
}
