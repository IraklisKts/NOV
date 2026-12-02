import { expect, test } from "@playwright/test";
import { ASSISTANT, HEAD_COACH, login, logout } from "./support/accounts";

test("ergometrics: testing day, fast entry with times, progress, delete", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ASSISTANT);
  await page.goto("/ergometrics");
  await expect(page.getByRole("heading", { name: "Εργομετρικά" })).toBeVisible();
  await expect(page.getByRole("link", { name: "24 Νοε 2026" })).toBeVisible();

  // Assistant creates a testing day with two tests
  const title = `E2E τεστ ${Date.now()}`;
  await page.getByRole("link", { name: "Νέα ημέρα τεστ" }).first().click();
  await page.getByLabel("Τίτλος").fill(title);
  await page.getByLabel("Κολύμβηση 50μ ελεύθερο").check();
  await page.getByLabel("Κολύμβηση 200μ ελεύθερο").check();
  await page.getByRole("button", { name: "Δημιουργία και καταχώριση" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  // Fast entry: Enter moves to the next athlete; m:ss.cc times are parsed
  const first = page.getByRole("textbox", { name: "Αλεξίου Δανάη – Κολύμβηση 50μ ελεύθερο" });
  await first.fill("31,5");
  await first.press("Enter");
  await expect(page.getByRole("textbox", { name: "Δημάκη Ιφιγένεια – Κολύμβηση 50μ ελεύθερο" })).toBeFocused();
  await page.keyboard.type("x1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Δημάκη Ιφιγένεια – Κολύμβηση 50μ ελεύθερο" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  const long = page.getByRole("textbox", { name: "Αλεξίου Δανάη – Κολύμβηση 200μ ελεύθερο" });
  await long.fill("2:31.4");
  await long.press("Tab");
  await expect(page.getByLabel("Αποθηκεύτηκε")).toHaveCount(2);

  // Persisted (and shown as m:ss.cc after reload)
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Αλεξίου Δανάη – Κολύμβηση 50μ ελεύθερο" })).toHaveValue("31.50");
  await expect(page.getByRole("textbox", { name: "Αλεξίου Δανάη – Κολύμβηση 200μ ελεύθερο" })).toHaveValue("2:31.40");
  await expect(page.getByText("Ρεκόρ").first()).toBeVisible();

  // Only head coaches delete a testing day
  await expect(page.getByRole("button", { name: "Διαγραφή ημέρας τεστ" })).toHaveCount(0);
  const url = page.url();
  await logout(page);
  await login(page, HEAD_COACH);
  await page.goto(url);
  await page.getByRole("button", { name: "Διαγραφή ημέρας τεστ" }).click();
  await page.getByRole("button", { name: "Διαγραφή ημέρας τεστ" }).click();
  await expect(page).toHaveURL(/\/ergometrics$/);
  await expect(page.getByText(title)).toHaveCount(0);

  // Progress view and athlete profile
  await expect(page.getByRole("heading", { name: "Εξέλιξη" })).toBeVisible();
  await page.getByRole("link", { name: "Αλεξίου Δανάη" }).click();
  await expect(page).toHaveURL(/athlete=/);
});
