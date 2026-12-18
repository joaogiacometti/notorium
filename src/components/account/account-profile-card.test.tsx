import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccountProfileCard } from "@/components/account/account-profile-card";
import { libraryKeys } from "@/lib/client-cache/queries";

const { updateAccountMock, routerRefreshMock } = vi.hoisted(() => ({
  updateAccountMock: vi.fn(),
  routerRefreshMock: vi.fn(),
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/account", () => ({ updateAccount: updateAccountMock }));
vi.mock("@/lib/read-api/account", () => ({
  fetchAccountSettings: vi.fn(() => new Promise(() => {})),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefreshMock }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
});

async function renderProfile(queryClient = new QueryClient()) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <AccountProfileCard
          name="Ada"
          email="ada@example.com"
          memberSince="January 1, 2026"
        />
      </QueryClientProvider>,
    );
  });
  const input = container.querySelector<HTMLInputElement>("#form-account-name");
  if (!input) throw new Error("Display name input missing");
  return input;
}

async function blur(input: HTMLInputElement) {
  await act(async () => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
}

async function typeName(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("refreshes the cached settings after a rename so reopening shows the new name", async () => {
  updateAccountMock.mockResolvedValueOnce({ success: true });
  const queryClient = new QueryClient();
  queryClient.setQueryData(libraryKeys.accountSettings, { name: "Ada" });
  const input = await renderProfile(queryClient);

  await typeName(input, "Grace");
  await act(async () => {
    container
      .querySelector("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

  expect(updateAccountMock).toHaveBeenCalledWith({ name: "Grace" });
  expect(
    queryClient.getQueryState(libraryKeys.accountSettings)?.isInvalidated,
  ).toBe(true);
});

it("saves a changed name when the field loses focus", async () => {
  updateAccountMock.mockResolvedValueOnce({ success: true });
  const input = await renderProfile();

  await typeName(input, "Grace");
  await blur(input);

  expect(updateAccountMock).toHaveBeenCalledExactlyOnceWith({ name: "Grace" });
});

it("protects the submitted name from edits until the response arrives", async () => {
  const result = Promise.withResolvers<{ success: true }>();
  updateAccountMock.mockReturnValueOnce(result.promise);
  const input = await renderProfile();
  await typeName(input, "Grace");
  await blur(input);
  expect(input.readOnly).toBe(true);
  await act(async () => result.resolve({ success: true }));
  expect(input.readOnly).toBe(false);
});

it("does not save when the field loses focus unchanged", async () => {
  const input = await renderProfile();
  await blur(input);

  expect(updateAccountMock).not.toHaveBeenCalled();
});

it("saves a changed name when Escape closes the dialog", async () => {
  updateAccountMock.mockResolvedValueOnce({ success: true });
  const input = await renderProfile();

  await typeName(input, "Grace");
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });

  expect(updateAccountMock).toHaveBeenCalledExactlyOnceWith({ name: "Grace" });
});
