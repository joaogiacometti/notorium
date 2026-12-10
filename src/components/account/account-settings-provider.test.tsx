import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountSettingsProvider } from "@/components/account/account-settings-provider";

const { routerReplaceMock, fetchAccountSettingsMock } = vi.hoisted(() => ({
  routerReplaceMock: vi.fn(),
  fetchAccountSettingsMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplaceMock }),
}));

vi.mock("@/lib/read-api/account", () => ({
  fetchAccountSettings: fetchAccountSettingsMock,
}));

vi.mock("@/components/account/settings-dialog", () => ({
  SettingsDialog: ({
    open,
    activeSection,
    isLoading,
    onRetry,
  }: {
    open: boolean;
    activeSection: string;
    isLoading: boolean;
    onRetry: () => void;
  }) =>
    open ? (
      <div
        data-testid="settings-dialog"
        data-loading={isLoading ? "true" : "false"}
      >
        {activeSection}
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    ) : null,
}));

describe("AccountSettingsProvider deep link", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    fetchAccountSettingsMock.mockImplementation(() => new Promise(() => {}));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    window.history.replaceState(null, "", "/");
    vi.resetAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function renderProvider() {
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <AccountSettingsProvider userId="user-1">
            <span>app</span>
          </AccountSettingsProvider>
        </QueryClientProvider>,
      );
    });
  }

  // Regression: stripping the param with a raw history.replaceState ran before
  // the Next.js router patched history, so the router kept the old URL and the
  // next Server Action restored `?settings=` (and a reload reopened the dialog).
  it("opens the requested section and strips the param through the router", async () => {
    window.history.replaceState(
      null,
      "",
      "/flashcards?settings=flashcards&folderId=folder-1",
    );

    await renderProvider();

    expect(
      container.querySelector('[data-testid="settings-dialog"]')?.textContent,
    ).toContain("flashcards");
    expect(routerReplaceMock).toHaveBeenCalledWith(
      "/flashcards?folderId=folder-1",
      {
        scroll: false,
      },
    );
  });

  it("leaves the URL alone when no deep link is present", async () => {
    window.history.replaceState(null, "", "/flashcards");

    await renderProvider();

    expect(
      container.querySelector('[data-testid="settings-dialog"]'),
    ).toBeNull();
    expect(routerReplaceMock).not.toHaveBeenCalled();
  });

  // Regression: after an error, TanStack Query's isLoading stays false on
  // refetch; the dialog must still enter its loading state while retrying.
  it("reports loading again while retrying after a failed fetch", async () => {
    fetchAccountSettingsMock
      .mockRejectedValueOnce(new Error("boom"))
      .mockImplementationOnce(() => new Promise(() => {}));
    window.history.replaceState(null, "", "/flashcards?settings=account");

    await renderProvider();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const dialog = container.querySelector('[data-testid="settings-dialog"]');
    expect(dialog?.getAttribute("data-loading")).toBe("false");

    const retryButton = dialog?.querySelector("button");
    await act(async () => {
      retryButton?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(dialog?.getAttribute("data-loading")).toBe("true");
  });
});
