import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShortcutsProvider } from "@/components/shortcuts/shortcuts-provider";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

function press(init: KeyboardEventInit) {
  act(() => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, ...init }),
    );
  });
}

function getDialog() {
  return document.querySelector('[role="dialog"]');
}

describe("ShortcutsProvider", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root.render(
        <ShortcutsProvider>
          <p>Page</p>
        </ShortcutsProvider>,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("ignores a lone ?", () => {
    press({ key: "?", code: "Slash", shiftKey: true });
    expect(getDialog()).toBeNull();
  });

  it("leaves Ctrl+- to the browser where that key sits on Slash", () => {
    press({ key: "-", code: "Slash", ctrlKey: true });
    expect(getDialog()).toBeNull();
  });

  it("opens the help on Ctrl+/ and ⌘/", () => {
    press({ key: "/", code: "Slash", ctrlKey: true });
    expect(getDialog()).not.toBeNull();

    press({ key: "Escape" });
    expect(getDialog()).toBeNull();

    press({ key: "/", code: "Slash", metaKey: true });
    expect(getDialog()).not.toBeNull();
  });
});
