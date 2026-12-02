import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserAccessManagementCard } from "@/components/admin/user-access-management-card";
import type { ManagedUser } from "@/lib/auth/access-control";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/actions/account", () => ({
  updateUserAccessStatus: vi.fn(),
}));

function createUser(overrides: Partial<ManagedUser>): ManagedUser {
  return {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    accessStatus: "pending",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("UserAccessManagementCard", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function render(users: ManagedUser[]) {
    await act(async () => {
      root.render(<UserAccessManagementCard users={users} />);
    });
  }

  it("lists pending users first and counts them against everyone", async () => {
    await render([
      createUser({ id: "user-1", name: "Ada Lovelace" }),
      createUser({
        id: "user-2",
        name: "Alan Turing",
        email: "alan@example.com",
        accessStatus: "approved",
      }),
    ]);

    const body = container.querySelector('[data-slot="table-body"]');
    expect(body?.textContent).toContain("Ada Lovelace");
    expect(body?.textContent).toContain("ada@example.com");
    expect(body?.textContent).toContain("Pending");
    expect(body?.textContent).not.toContain("Alan Turing");
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      "1 of 2 users",
    );
    expect(
      container.querySelector('button[aria-label="Open user actions"]'),
    ).not.toBeNull();
  });

  it("shows an empty state instead of the table when there are no users", async () => {
    await render([]);

    expect(container.textContent).toContain("No other users yet.");
    expect(container.querySelector("table")).toBeNull();
  });
});
