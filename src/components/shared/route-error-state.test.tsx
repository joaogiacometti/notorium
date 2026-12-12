import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RouteErrorState } from "@/components/shared/route-error-state";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("retries the failed segment and links home", async () => {
  const retry = vi.fn();
  await act(async () => {
    root.render(<RouteErrorState retry={retry} />);
  });

  const tryAgain = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "Try again",
  );
  await act(async () => tryAgain?.click());

  expect(retry).toHaveBeenCalledOnce();
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/");
});
