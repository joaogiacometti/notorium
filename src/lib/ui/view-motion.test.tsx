import { afterEach, expect, it, vi } from "vitest";
import { runViewMotion } from "./view-motion";

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "startViewTransition");
});

it("applies the next view immediately when reduced motion is enabled", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)",
  }));
  // A browser normally defers the update until it has captured the old view.
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: () => ({ finished: Promise.resolve() }),
  });
  let question = 1;
  runViewMotion("quiz-step", "forward", () => {
    question++;
  });
  expect(question).toBe(2);
});
