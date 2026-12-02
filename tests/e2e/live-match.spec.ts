import { expect, test } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";

test("live tracking: kick-off, record, undo, offline queue, verify, analytics", async ({ page, context }) => {
  test.setTimeout(180_000);
  await login(page, HEAD_COACH);

  // The seeded upcoming match has a draft plan: finalise it.
  await page.goto("/matches");
  await page.getByRole("link").filter({ hasText: "Αγωνιστική 6" }).first().click();
  await expect(page).toHaveURL(/\/matches\/[0-9a-f-]{36}$/);
  const matchUrl = page.url();
  await page.getByRole("link", { name: "Προετοιμασία" }).click();
  await expect(page.getByRole("button", { name: /Οριστικοποίηση|Επαναφορά σε πρόχειρο/ })).toBeVisible();
  const finalise = page.getByRole("button", { name: "Οριστικοποίηση" });
  if (await finalise.isVisible()) await finalise.click();
  await expect(page.getByText("Το πλάνο είναι οριστικό", { exact: false })).toBeVisible();

  // Kick-off
  await page.goto(`${matchUrl}/live`);
  await page.getByRole("button", { name: "Έναρξη καταγραφής" }).click();
  await expect(page.getByText("Συγχρονισμένο")).toBeVisible({ timeout: 20_000 });

  // Goal by #5, no assist, no location
  await page.getByRole("button", { name: "Γκολ", exact: true }).click();
  await page.getByRole("button", { name: /^#5 / }).click();
  await page.getByRole("button", { name: "Χωρίς ασίστ" }).click();
  await page.getByRole("button", { name: "Χωρίς θέση" }).click();
  await expect(page.getByText(/ΝΟΒ 1 – 0/)).toBeVisible();

  // Opponent goal in man-down, then undo it
  await page.getByRole("button", { name: "Παίκτρια −1 (5v6)" }).click();
  await page.getByRole("button", { name: "Γκολ αντιπάλου" }).click();
  await page.getByRole("button", { name: "Χωρίς θέση" }).click();
  await expect(page.getByText(/ΝΟΒ 1 – 1/)).toBeVisible();
  await page.getByRole("button", { name: "Αναίρεση τελευταίου" }).click();
  await expect(page.getByText(/ΝΟΒ 1 – 0/)).toBeVisible();

  // Offline: a steal is queued on the device, then sent when back online
  await context.setOffline(true);
  await page.getByRole("button", { name: "Κλέψιμο" }).click();
  await page.getByRole("button", { name: /^#2 / }).click();
  await expect(page.getByText(/Εκκρεμούν \d/)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Συγχρονισμένο")).toBeVisible({ timeout: 20_000 });

  // Survives a reload (server has the events)
  await page.reload();
  await expect(page.getByText(/ΝΟΒ 1 – 0/)).toBeVisible({ timeout: 20_000 });

  // Review & verify
  await page.goto(`${matchUrl}/review`);
  await expect(page.getByText("Προσωρινά", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Επαλήθευση στατιστικών" }).click();
  await expect(page.getByText("Επαληθευμένα").first()).toBeVisible();

  // Analytics includes verified matches only
  await page.goto("/analytics");
  await expect(page.getByText("Νίκες-Ισοπαλίες-Ήττες")).toBeVisible();
  await expect(page.getByText("Χάρτης σουτ ΝΟΒ")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Τερματοφύλακες" })).toBeVisible();

  // Reopen for the next run
  await page.goto(`${matchUrl}/review`);
  await page.getByRole("button", { name: "Άνοιγμα για διορθώσεις" }).click();
  await expect(page.getByRole("button", { name: "Επαλήθευση στατιστικών" })).toBeVisible();
});
