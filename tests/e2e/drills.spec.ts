import { expect, test } from "@playwright/test";
import { ASSISTANT, HEAD_COACH, login, logout } from "./support/accounts";

test("drill library: search, create with categories, favourite, visibility", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);
  await page.goto("/drills");
  await expect(page.getByRole("link", { name: "Αντεπίθεση 3v2" })).toBeVisible();

  // Accent-insensitive search
  await page.getByRole("searchbox", { name: "Αναζήτηση" }).fill("αντεπιθεση");
  await page.getByRole("button", { name: "Αναζήτηση" }).click();
  await expect(page.getByText("1 άσκηση")).toBeVisible();

  // Create a private drill
  const name = `E2E άσκηση ${Date.now()}`;
  await page.goto("/drills/new");
  await page.getByLabel("Όνομα άσκησης").fill(name);
  await page.getByLabel("Σουτ").check();
  await page.getByLabel("Οδηγίες βήμα-βήμα").fill("Βήμα ένα\nΒήμα δύο");
  await page.getByLabel("Ορατότητα").selectOption("private");
  await page.getByLabel("Σύνδεσμοι βίντεο").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Δημιουργία" }).click();
  await expect(page.getByText("Μη έγκυρη τιμή")).toBeVisible();
  await page.getByLabel("Σύνδεσμοι βίντεο").fill("https://example.com/video");
  await page.getByRole("button", { name: "Δημιουργία" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Βήμα δύο")).toBeVisible();
  await expect(page.getByText("Ιδιωτική")).toBeVisible();

  // Favourite a shared drill
  await page.goto("/drills");
  const card = page.locator("li").filter({ hasText: "Άμυνα M-drop" });
  await card.getByRole("button", { name: "Αγαπημένη" }).click();
  await expect(card.getByRole("button", { name: "Αφαίρεση από αγαπημένες" })).toBeVisible();
  await card.getByRole("button", { name: "Αφαίρεση από αγαπημένες" }).click();

  // The assistant cannot see the head coach's private drill
  await logout(page);
  await login(page, ASSISTANT);
  await page.goto("/drills");
  await expect(page.getByRole("link", { name: "Αντεπίθεση 3v2" })).toBeVisible();
  await expect(page.getByRole("link", { name })).toHaveCount(0);
});
