import { redirect } from "next/navigation";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteAccountDialog } from "@/components/account/delete-account-dialog";
import { fetchReadingFile } from "@/lib/read-api/reading-file";
import { themeStorageKey } from "@/lib/theme";
import { FakeCacheStorage } from "@/test/fake-cache-storage";

const { deleteAccountMock, setThemeMock, toastErrorMock } = vi.hoisted(() => ({
  deleteAccountMock: vi.fn(),
  setThemeMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/account", () => ({
  deleteAccount: deleteAccountMock,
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

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  // "Dismiss" stands in for Esc, the overlay, and the close icon.
  Dialog: ({
    children,
    open,
    onOpenChange,
  }: {
    children: React.ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div>
        {children}
        <button type="button" onClick={() => onOpenChange(false)}>
          Dismiss
        </button>
      </div>
    ) : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: React.ReactNode }) => (
    <h2>{children}</h2>
  ),
}));

vi.mock("@/components/shared/async-button-content", () => ({
  AsyncButtonContent: ({
    idleLabel,
  }: {
    idleLabel: string;
    pending: boolean;
  }) => idleLabel,
}));

vi.mock("@/lib/server/server-action-errors", () => ({
  resolveActionErrorMessage: ({ errorCode }: { errorCode: string }) =>
    errorCode === "account.invalidPassword"
      ? "Incorrect password."
      : "Failed to delete account.",
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;

  valueSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function findButton(container: HTMLElement, label: string) {
  return Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent === label,
  );
}

function findDeleteButton(container: HTMLElement) {
  return findButton(container, "Delete account");
}

async function dismiss(container: HTMLElement) {
  await act(async () => {
    findButton(container, "Dismiss")?.dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
  });
}

async function enterPassword(container: HTMLElement, value: string) {
  const input = container.querySelector<HTMLInputElement>(
    'input[type="password"]',
  );
  expect(input).toBeTruthy();
  await act(async () => {
    if (input) setInputValue(input, value);
  });
}

async function clickDelete(container: HTMLElement) {
  const button = findDeleteButton(container);
  expect(button).toBeTruthy();
  await act(async () => {
    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("DeleteAccountDialog", () => {
  let container: HTMLDivElement;
  let root: Root;
  let removeItemMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    removeItemMock = vi.fn();
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: vi.fn((key: string) =>
          key === themeStorageKey ? "dark" : null,
        ),
        setItem: vi.fn(),
        removeItem: removeItemMock,
        clear: vi.fn(),
      },
      configurable: true,
    });
    deleteAccountMock.mockReset();
    setThemeMock.mockReset();
    toastErrorMock.mockReset();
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

  it("keeps deletion disabled until the password is entered", async () => {
    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={vi.fn()} />);
    });

    expect(findDeleteButton(container)?.disabled).toBe(true);
    await clickDelete(container);
    expect(deleteAccountMock).not.toHaveBeenCalled();

    await enterPassword(container, "correct-password");
    expect(findDeleteButton(container)?.disabled).toBe(false);
  });

  it("clears the typed password when the dialog closes", async () => {
    const onOpenChange = vi.fn();
    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={onOpenChange} />);
    });
    await enterPassword(container, "typed-password");
    await dismiss(container);

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await act(async () => {
      root.render(
        <DeleteAccountDialog open={false} onOpenChange={onOpenChange} />,
      );
    });
    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={onOpenChange} />);
    });

    expect(
      container.querySelector<HTMLInputElement>('input[type="password"]')
        ?.value,
    ).toBe("");
    expect(findDeleteButton(container)?.disabled).toBe(true);
  });

  it("stays open while the deletion is running", async () => {
    let settle: (result: unknown) => void = () => {};
    deleteAccountMock.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    const onOpenChange = vi.fn();

    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={onOpenChange} />);
    });
    await enterPassword(container, "wrong-password");
    await clickDelete(container);
    await dismiss(container);

    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => {
      settle({ success: false, errorCode: "account.invalidPassword" });
    });
    expect(container.textContent).toContain("Incorrect password.");
  });

  it("sends the password and clears the theme and kept files when deletion redirects to login", async () => {
    const storage = new FakeCacheStorage();
    vi.stubGlobal("caches", storage);
    vi.stubGlobal("fetch", async () => new Response("book"));
    await fetchReadingFile("/book.epub");
    await vi.waitFor(() => expect(storage.fileCount).toBe(1));
    deleteAccountMock.mockImplementationOnce(async () => redirect("/login"));

    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={vi.fn()} />);
    });
    await enterPassword(container, "correct-password");
    await clickDelete(container);

    expect(deleteAccountMock).toHaveBeenCalledWith({
      password: "correct-password",
    });
    expect(setThemeMock).toHaveBeenCalledWith("system");
    expect(removeItemMock).toHaveBeenCalledWith(themeStorageKey);
    expect(storage.fileCount).toBe(0);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("shows a wrong password on the field and stays on the page", async () => {
    deleteAccountMock.mockResolvedValue({
      success: false,
      errorCode: "account.invalidPassword",
    });

    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={vi.fn()} />);
    });
    await enterPassword(container, "wrong-password");
    await clickDelete(container);

    expect(container.textContent).toContain("Incorrect password.");
    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(setThemeMock).not.toHaveBeenCalled();
    expect(removeItemMock).not.toHaveBeenCalled();
  });

  it("does not clear the theme when deletion fails", async () => {
    deleteAccountMock.mockResolvedValue({
      success: false,
      errorCode: "account.deleteFailed",
    });

    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={vi.fn()} />);
    });
    await enterPassword(container, "correct-password");
    await clickDelete(container);

    expect(deleteAccountMock).toHaveBeenCalledOnce();
    expect(setThemeMock).not.toHaveBeenCalled();
    expect(removeItemMock).not.toHaveBeenCalled();
    expect(toastErrorMock).toHaveBeenCalledWith("Failed to delete account.");
  });

  it("shows a retry message and stays on the page when the request is rejected", async () => {
    deleteAccountMock.mockRejectedValue(new Error("429 Too Many Requests"));

    await act(async () => {
      root.render(<DeleteAccountDialog open onOpenChange={vi.fn()} />);
    });
    await enterPassword(container, "correct-password");
    await clickDelete(container);

    expect(deleteAccountMock).toHaveBeenCalledOnce();
    expect(setThemeMock).not.toHaveBeenCalled();
    expect(removeItemMock).not.toHaveBeenCalled();
    expect(toastErrorMock).toHaveBeenCalledWith(
      "Request failed. Wait a minute and try again.",
    );
  });
});
