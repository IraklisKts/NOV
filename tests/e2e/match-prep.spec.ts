import { expect, test, type Page } from "@playwright/test";
import { ASSISTANT, HEAD_COACH, login, logout } from "./support/accounts";

/** Roster row of one athlete on the preparation screen. */
const row = (page: Page, name: string) =>
  page
    .locator("li")
    .filter({ hasText: name })
    .filter({ has: page.getByRole("checkbox") });

test("head coach finalises a valid match plan; assistant sees it read-only", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);
  await page.goto("/matches");
  // The seed prepares a draft plan for the first upcoming league match.
  await page
    .getByRole("link")
    .filter({ hasText: "Αγωνιστική 6" }) // the seeded match with a preparation plan
    .first()
    .click();
  await page.getByRole("link", { name: "Προετοιμασία" }).click();
  await expect(page).toHaveURL(/\/prepare$/);
  const prepareUrl = page.url();

  const reopen = page.getByRole("button", { name: "Επαναφορά σε πρόχειρο" });
  if (await reopen.isVisible()) await reopen.click();
  await expect(page.getByRole("button", { name: "Οριστικοποίηση" })).toBeVisible();

  // Remove a field player from the starting seven → the competition rule blocks finalisation.
  const starterBox = row(page, "Δημάκη Ιφιγένεια").getByRole("checkbox", { name: "Βασική" });
  await starterBox.uncheck();
  await expect(page.getByText("Η βασική επτάδα πρέπει να έχει 6 παίκτριες πεδίου (τώρα: 5).")).toBeVisible();
  await page.getByRole("button", { name: "Οριστικοποίηση" }).click();
  await expect(page.getByText("Το πλάνο δεν οριστικοποιήθηκε. Δείτε τα σφάλματα.")).toBeVisible();

  // Put her back and finalise: the database validates and locks the plan.
  await row(page, "Δημάκη Ιφιγένεια").getByRole("checkbox", { name: "Βασική" }).check();
  await expect(page.getByText("Το πλάνο είναι έγκυρο.")).toBeVisible();
  await page.getByRole("button", { name: "Οριστικοποίηση" }).click();
  await expect(page.getByText("Το πλάνο είναι οριστικό", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Επαναφορά σε πρόχειρο" })).toBeVisible();

  // Assistant: final plan is read-only, no finalise / reopen.
  await logout(page);
  await login(page, ASSISTANT);
  await page.goto(prepareUrl);
  await expect(page.getByText("Το πλάνο είναι οριστικό", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Επαναφορά σε πρόχειρο" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Οριστικοποίηση" })).toHaveCount(0);

  // Leave the seed plan as a draft for the next run.
  await logout(page);
  await login(page, HEAD_COACH);
  await page.goto(prepareUrl);
  await page.getByRole("button", { name: "Επαναφορά σε πρόχειρο" }).click();
  await expect(page.getByRole("button", { name: "Οριστικοποίηση" })).toBeVisible();
});
