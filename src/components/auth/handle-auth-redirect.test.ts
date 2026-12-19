// @vitest-environment jsdom

import { redirect } from "next/navigation";
import { beforeEach, expect, it, vi } from "vitest";
import { handleAuthRedirect } from "@/components/auth/handle-auth-redirect";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

beforeEach(() => {
  toastError.mockClear();
});

it.each(["/home", "/login?pendingApproval=1"])(
  "treats a server redirect to %s as success without a toast",
  async (redirectTo) => {
    await handleAuthRedirect(
      Promise.resolve().then(() => redirect(redirectTo)),
    );
    expect(toastError).not.toHaveBeenCalled();
  },
);

it("shows the account status returned by the action", async () => {
  await handleAuthRedirect(
    Promise.resolve({ success: false, errorCode: "auth.accessPending" }),
  );
  expect(toastError).toHaveBeenCalledWith("Your account is pending approval.");
});

it("offers a retry without exposing a firewall response", async () => {
  await handleAuthRedirect(
    Promise.reject(new Error("private firewall response")),
  );
  expect(toastError).toHaveBeenCalledWith(
    "Request failed. Wait a minute and try again.",
  );
});
