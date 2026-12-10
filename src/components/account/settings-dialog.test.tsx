import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsDialog } from "@/components/account/settings-dialog";

vi.mock("@/app/actions/account", () => ({}));
vi.mock("@/components/account/appearance-card", () => ({
  AppearanceCard: () => <div data-slot="settings-row">Appearance controls</div>,
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

describe("SettingsDialog loading and error states", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("shows a visible skeleton status region while account settings load", () => {
    act(() => {
      root.render(
        <SettingsDialog
          open
          onOpenChange={vi.fn()}
          activeSection="account"
          onSelectSection={vi.fn()}
          settings={undefined}
          isLoading
          onRetry={vi.fn()}
        />,
      );
    });

    const section = document.body.querySelector("section");
    expect(section).not.toBeNull();
    // Regression: when not searching, SettingsPage must not enter filtering
    // mode, which hides sections that have no settings-row children.
    expect(section?.hasAttribute("data-filtering")).toBe(false);

    const status = section?.querySelector('[role="status"]');
    expect(status?.textContent).toContain("Loading settings…");
    expect(
      status?.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(0);
  });

  it("shows the retry action when loading fails and invokes onRetry", () => {
    const onRetry = vi.fn();

    act(() => {
      root.render(
        <SettingsDialog
          open
          onOpenChange={vi.fn()}
          activeSection="flashcards"
          onSelectSection={vi.fn()}
          settings={undefined}
          isLoading={false}
          onRetry={onRetry}
        />,
      );
    });

    const section = document.body.querySelector("section");
    expect(section?.hasAttribute("data-filtering")).toBe(false);
    expect(section?.textContent).toContain("Couldn't load your settings.");

    const retryButton = Array.from(
      section?.querySelectorAll("button") ?? [],
    ).find((button) => button.textContent === "Retry");
    expect(retryButton).toBeDefined();

    act(() => {
      retryButton?.click();
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders Appearance immediately while account settings are still loading", () => {
    act(() => {
      root.render(
        <SettingsDialog
          open
          onOpenChange={vi.fn()}
          activeSection="appearance"
          onSelectSection={vi.fn()}
          settings={undefined}
          isLoading
          onRetry={vi.fn()}
        />,
      );
    });

    expect(document.body.textContent).toContain("Appearance controls");
    expect(document.body.querySelector('[role="status"]')).toBeNull();
  });
});
