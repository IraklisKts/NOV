import { expect, type Page } from "@playwright/test";

/** Synthetic seed accounts (supabase/seed.sql). Local test values only. */
export const PASSWORD = "NovPolo-dev-2026";
export const HEAD_COACH = { email: "head.coach@example.test", password: PASSWORD };
export const ASSISTANT = { email: "assistant.coach@example.test", password: PASSWORD };
export const ADMIN = { email: "club.admin@example.test", password: PASSWORD };

export async function login(page: Page, account: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").first().fill(account.email);
  await page.getByLabel("Κωδικός").fill(account.password);
  await page.getByRole("button", { name: "Σύνδεση", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function logout(page: Page) {
  await page.context().clearCookies();
}
