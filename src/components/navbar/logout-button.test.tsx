import { redirect } from "next/navigation";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LogoutButton } from "@/components/navbar/logout-button";
import { fetchReadingFile } from "@/lib/read-api/reading-file";
import { themeStorageKey } from "@/lib/theme";
import { FakeCacheStorage } from "@/test/fake-cache-storage";

const { logoutActionMock, setThemeMock, toastErrorMock } = vi.hoisted(() => ({
  logoutActionMock: vi.fn(),
  setThemeMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/auth", () => ({
  logoutAction: logoutActionMock,
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({
    setTheme: setThemeMock,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
  },
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenuItem: ({
    children,
    onClick,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
  }) => (
    <div
      role="menuitem"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          onClick?.();
        }
      }}
    >
      {children}
    </div>
  ),
}));

describe("LogoutButton", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: vi.fn((key: string) =>
          key === themeStorageKey ? "dark" : null,
        ),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      configurable: true,
    });
    logoutActionMock.mockImplementation(async () => redirect("/login"));
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("clears the stored theme and kept files when logout redirects to login", async () => {
    const storage = new FakeCacheStorage();
    vi.stubGlobal("caches", storage);
    vi.stubGlobal("fetch", async () => new Response("book"));
    await fetchReadingFile("/book.epub");
    await vi.waitFor(() => expect(storage.fileCount).toBe(1));
    await act(async () => {
      root.render(<LogoutButton />);
    });

    const button = container.querySelector(
      '[data-testid="account-menu-logout"]',
    );

    expect(button).toBeTruthy();

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(logoutActionMock).toHaveBeenCalledOnce();
    expect(setThemeMock).toHaveBeenCalledWith("system");
    expect(globalThis.localStorage.removeItem).toHaveBeenCalledWith(
      themeStorageKey,
    );
    expect(storage.fileCount).toBe(0);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("shows an error toast and keeps the theme when logout returns an error", async () => {
    logoutActionMock.mockResolvedValue({
      success: false,
      errorCode: "common.generic",
    });

    await act(async () => {
      root.render(<LogoutButton />);
    });

    const button = container.querySelector(
      '[data-testid="account-menu-logout"]',
    );

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(setThemeMock).not.toHaveBeenCalled();
    expect(globalThis.localStorage.removeItem).not.toHaveBeenCalled();
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
  });

  it("shows an error toast and keeps the theme when logout rejects", async () => {
    logoutActionMock.mockRejectedValue(new Error("network offline"));

    await act(async () => {
      root.render(<LogoutButton />);
    });

    const button = container.querySelector(
      '[data-testid="account-menu-logout"]',
    );

    await act(async () => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(setThemeMock).not.toHaveBeenCalled();
    expect(globalThis.localStorage.removeItem).not.toHaveBeenCalled();
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Something went wrong. Please try again.",
    );
  });
});
