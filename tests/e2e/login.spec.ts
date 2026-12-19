import { expect, test } from "@playwright/test";
import { expectNoDocumentOpen } from "./support/app-shell";
import { clearUserSessions, ensureE2EUser } from "./support/db";

test("approved user can log in and log out", async ({ page }) => {
  const user = await ensureE2EUser("approved");

  await page.goto("/login");
  await page.locator("#form-login-email").fill(user.email);
  await page.locator("#form-login-password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL((url) => url.pathname === "/home");
  await expectNoDocumentOpen(page);
  await expect(page.getByTestId("account-menu-trigger")).toBeVisible();

  await page.getByTestId("account-menu-trigger").click();
  await page.getByTestId("account-menu-logout").click();

  await page.waitForURL((url) => url.pathname === "/login");
  await expect(
    page.getByRole("heading", { name: "Sign in to Notorium", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

test("pending user learns the status only with the right password", async ({
  page,
}) => {
  const user = await ensureE2EUser("pending");
  await clearUserSessions(user.userId);

  await page.goto("/login");
  await page.locator("#form-login-email").fill(user.email);
  await page.locator("#form-login-password").fill(`${user.password}-wrong`);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Login failed.")).toBeVisible();
  await expect(page.getByText(/pending approval/i)).toHaveCount(0);

  await page.locator("#form-login-password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(
    page.getByRole("heading", { name: "Sign in to Notorium", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#form-login-email")).toBeVisible();
  await expect(page.locator("#form-login-password")).toBeVisible();
  await expect(page.getByText(/pending approval/i)).toBeVisible();
  await expect(page.getByTestId("account-menu-trigger")).toHaveCount(0);
});

test("blocked user cannot log in", async ({ page }) => {
  const user = await ensureE2EUser("blocked");
  await clearUserSessions(user.userId);

  await page.goto("/login");
  await page.locator("#form-login-email").fill(user.email);
  await page.locator("#form-login-password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(
    page.getByRole("heading", { name: "Sign in to Notorium", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#form-login-email")).toBeVisible();
  await expect(page.locator("#form-login-password")).toBeVisible();
  await expect(page.getByText(/access is blocked/i)).toBeVisible();
  await expect(page.getByTestId("account-menu-trigger")).toHaveCount(0);
});
