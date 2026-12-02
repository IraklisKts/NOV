import { expect, test } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";

test("roster search ignores Greek accents and case", async ({ page }) => {
  await login(page, HEAD_COACH);
  await page.goto("/athletes");
  await expect(page.getByText("18 αθλήτριες")).toBeVisible();
  await page.getByRole("searchbox", { name: "Αναζήτηση" }).fill("παπαδοπουλου");
  await expect(page.getByText("1 αθλήτρια")).toBeVisible();
  await expect(page.getByRole("link", { name: "Παπαδοπούλου Ρόδω" })).toBeVisible();
});

test("athlete profile shows only the minimised fields and history", async ({ page }) => {
  await login(page, HEAD_COACH);
  await page.goto("/athletes");
  await page.getByRole("link", { name: "Αλεξίου Δανάη" }).click();
  await expect(page.getByRole("heading", { name: "Δανάη Αλεξίου" })).toBeVisible();
  await expect(page.getByText("Ιστορικό ομάδων")).toBeVisible();
  await expect(page.getByText("ΑΜΚΑ", { exact: false })).toHaveCount(1); // only in the "not recorded" notice
  // Head coach can edit but not archive.
  await expect(page.getByRole("button", { name: "Αποθήκευση" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Αρχειοθέτηση" })).toHaveCount(0);
});
