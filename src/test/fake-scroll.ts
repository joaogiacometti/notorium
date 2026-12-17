import { act } from "react";
import { vi } from "vitest";

/**
 * Report a scroll of `element` to `scrollTop` with the given geometry, which
 * jsdom cannot lay out on its own.
 * @example await reportScroll(list, { scrollTop: 300 });
 */
export async function reportScroll(
  element: HTMLElement,
  {
    scrollTop,
    scrollHeight = 1200,
    clientHeight = 400,
  }: {
    scrollTop: number;
    scrollHeight?: number;
    clientHeight?: number;
  },
): Promise<void> {
  for (const [name, value] of Object.entries({
    scrollHeight,
    clientHeight,
    scrollTop,
  }))
    Object.defineProperty(element, name, { configurable: true, value });
  await act(async () => element.dispatchEvent(new Event("scroll")));
}

/**
 * Replace ResizeObserver with one whose callbacks the test fires, as when
 * observed content grows; only observers still connected are called.
 * Undo with `vi.unstubAllGlobals()`.
 * @example const resizeAll = stubResizeObservers(); resizeAll();
 */
export function stubResizeObservers(): () => void {
  const connected = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly #onResize: () => void;
      constructor(onResize: () => void) {
        this.#onResize = onResize;
      }
      observe() {
        connected.add(this.#onResize);
      }
      unobserve() {}
      disconnect() {
        connected.delete(this.#onResize);
      }
    },
  );
  return () =>
    act(() => {
      for (const onResize of connected) onResize();
    });
}
