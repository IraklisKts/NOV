import { expect, test, type Page } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";
import { mondayIn } from "./support/dates";

async function openPrepare(page: Page) {
  await page.goto("/matches");
  await page
    .getByRole("link")
    .filter({ hasText: "Αγωνιστική 6" }) // the seeded match with a preparation plan
    .first()
    .click();
  await page.getByRole("link", { name: "Προετοιμασία" }).click();
  await expect(page).toHaveURL(/\/prepare/);
}

test("match preparation: versions, attached plays, one final version, printable sheet", async ({ page }) => {
  test.setTimeout(150_000);
  await login(page, HEAD_COACH);
  await openPrepare(page);

  // Attach a play to the current version (if not already attached)
  const playName = "6v5 4-2 βασική κυκλοφορία";
  const attached = page
    .locator("li")
    .filter({ hasText: playName })
    .getByRole("button", { name: /Αφαίρεση/ });
  if ((await attached.count()) === 0) {
    await page.getByLabel("Επιλογή συστήματος").selectOption({ label: playName });
    await page.getByRole("button", { name: "Επισύναψη" }).click();
  }
  await expect(page.locator(`svg[aria-label="${playName}"]`)).toBeVisible();

  // New version copies players and plays
  await page.getByRole("button", { name: "Νέα έκδοση (αντίγραφο)" }).click();
  await expect(page).toHaveURL(/\?plan=/);
  const v2Url = page.url();
  await expect(page.locator(`svg[aria-label="${playName}"]`)).toBeVisible();
  await page.getByLabel("Όνομα έκδοσης (π.χ. Πλάνο Β)").fill("Πλάνο Β");
  await page.getByRole("button", { name: "Αποθήκευση πρόχειρου" }).click();
  await expect(page.getByRole("link", { name: "Πλάνο Β" })).toBeVisible();

  // Finalise this version
  await page.getByRole("button", { name: "Οριστικοποίηση" }).click();
  await expect(page.getByText("Το πλάνο είναι οριστικό", { exact: false })).toBeVisible();

  // Printable sheet for this version
  await page.getByRole("link", { name: "Φύλλο αγώνα" }).click();
  await expect(page.getByRole("heading", { name: /Φύλλο αγώνα/ })).toBeVisible();
  await expect(page.getByText("Πλάνο Β", { exact: false })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Αλεξίου Δανάη" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Εκτύπωση" })).toBeVisible();

  // Leave seed data reusable: reopen the version as draft
  await page.goto(v2Url);
  await page.getByRole("button", { name: "Επαναφορά σε πρόχειρο" }).click();
  await expect(page.getByRole("button", { name: "Οριστικοποίηση" })).toBeVisible();
});

test("training session: attach a play", async ({ page }) => {
  await login(page, HEAD_COACH);
  await page.goto(`/training?week=${mondayIn(3)}`);
  await page.getByRole("link").filter({ hasText: "Προγραμματισμένη" }).first().click();
  await page.getByRole("tab", { name: /Πλάνο/ }).click();
  const playName = "Άμυνα M-drop";
  const remove = page
    .locator("li")
    .filter({ hasText: playName })
    .getByRole("button", { name: /Αφαίρεση/ });
  await expect(page.getByRole("heading", { name: "Τακτικά συστήματα" })).toBeVisible();
  if ((await remove.count()) > 0) await remove.click(); // left over from a previous run
  const option = page.getByLabel("Επιλογή συστήματος").locator("option", { hasText: playName });
  await expect(option).toHaveCount(1);
  await page.getByLabel("Επιλογή συστήματος").selectOption({ label: playName });
  await page.getByRole("button", { name: "Επισύναψη" }).click();
  await expect(page.locator(`svg[aria-label="${playName}"]`)).toBeVisible();
});
