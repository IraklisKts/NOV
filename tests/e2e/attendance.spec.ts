import { expect, test } from "@playwright/test";
import { ASSISTANT, login } from "./support/accounts";

test("assistant records attendance poolside and it persists", async ({ page }) => {
  await login(page, ASSISTANT);
  await page.goto("/training?week=2026-11-30");
  const firstCompleted = page.getByRole("link").filter({ hasText: "Ολοκληρώθηκε" }).first();
  await firstCompleted.click();
  await expect(page).toHaveURL(/\/training\/[0-9a-f-]{36}$/);

  await page.getByRole("tab", { name: /Παρουσίες/ }).click();
  const firstRow = page.getByRole("group").first();
  const pressed = firstRow.locator("button[aria-pressed=true]");
  const original = (await pressed.textContent())?.trim();
  const target = original === "Απούσα" ? "Παρούσα" : "Απούσα";

  await firstRow.getByRole("button", { name: target, exact: true }).click();
  await expect(firstRow.getByRole("button", { name: target, exact: true })).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  const rowAfter = page.getByRole("group").first();
  await expect(rowAfter.getByRole("button", { name: target, exact: true })).toHaveAttribute("aria-pressed", "true");

  // Restore the original value so the seed data stays as it was.
  if (original) await rowAfter.getByRole("button", { name: original, exact: true }).click();
  await expect(rowAfter.getByRole("button", { name: original ?? target, exact: true })).toHaveAttribute("aria-pressed", "true");
});
