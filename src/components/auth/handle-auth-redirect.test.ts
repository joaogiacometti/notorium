// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { handleAuthRedirect } from "@/components/auth/handle-auth-redirect";
import { stubWindowLocationAssign } from "@/test/fake-window-location";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError } }));

beforeEach(() => {
  stubWindowLocationAssign();
  toastError.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["/", "/login?pendingApproval=1"])(
  "navigates to %s on success",
  async (redirectTo) => {
    await handleAuthRedirect(
      Promise.resolve({ success: true, data: { redirectTo } }),
    );
    expect(window.location.assign).toHaveBeenCalledWith(redirectTo);
  },
);

it("shows the account status returned by the action", async () => {
  await handleAuthRedirect(
    Promise.resolve({ success: false, errorCode: "auth.accessPending" }),
  );
  expect(toastError).toHaveBeenCalledWith("Your account is pending approval.");
  expect(window.location.assign).not.toHaveBeenCalled();
});

it("offers a retry without exposing a firewall response or navigating away", async () => {
  await handleAuthRedirect(
    Promise.reject(new Error("private firewall response")),
  );
  expect(toastError).toHaveBeenCalledWith(
    "Request failed. Wait a minute and try again.",
  );
  expect(window.location.assign).not.toHaveBeenCalled();
});
