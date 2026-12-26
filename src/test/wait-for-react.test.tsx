import { act, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { waitForReact } from "@/test/wait-for-react";

function DelayedCounter() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (count === 2) return;
    const timer = setTimeout(() => setCount(count + 1), 1);
    return () => clearTimeout(timer);
  }, [count]);
  return <span>{count}</span>;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(["real", "fake"])(
  "flushes successive renders with %s timers",
  async (clock) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    if (clock === "fake") vi.useFakeTimers();
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await act(async () => root.render(<DelayedCounter />));
      await waitForReact(() => expect(container.textContent).toBe("2"));
    } finally {
      await act(async () => root.unmount());
    }
  },
);

it("reports the last failed assertion when time runs out", async () => {
  vi.useFakeTimers();
  let message = "Loading";
  setTimeout(() => {
    message = "The dialog never opened";
  }, 20);

  await expect(
    waitForReact(() => {
      throw new Error(message);
    }),
  ).rejects.toThrow("The dialog never opened");
});
