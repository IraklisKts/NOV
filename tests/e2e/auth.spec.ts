import { expect, test } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";

test("anonymous visitors are sent to the login page", async ({ page }) => {
  await page.goto("/athletes");
  await expect(page).toHaveURL(/\/login\?next=%2Fathletes/);
  await expect(page.getByRole("heading", { name: "Σύνδεση" })).toBeVisible();
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").first().fill(HEAD_COACH.email);
  await page.getByLabel("Κωδικός").fill("wrong-password-123");
  await page.getByRole("button", { name: "Σύνδεση", exact: true }).click();
  await expect(page.getByText("Λάθος email ή κωδικός.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("head coach signs in, sees her team, and has no admin access", async ({ page }) => {
  await login(page, HEAD_COACH);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator("main").getByText("Κορασίδες · 2026-27")).toBeVisible();
  await expect(page.getByRole("link", { name: "Διαχείριση" })).toHaveCount(0);

  await page.goto("/admin");
  await expect(page.getByText("Η διαχείριση είναι διαθέσιμη μόνο σε διαχειριστές του ομίλου.")).toBeVisible();
});

test("language can be switched to English and back", async ({ page }) => {
  await login(page, HEAD_COACH);
  await page.goto("/settings");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Ελληνικά" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "el");
});
