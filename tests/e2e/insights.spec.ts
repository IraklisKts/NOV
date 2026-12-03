import { expect, test } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";

test("ergometrics: targets, paper sheet and athlete comparison", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);

  // Edit a target in the catalogue (and restore it)
  await page.goto("/ergometrics/tests");
  const row = page.getByRole("row").filter({ hasText: "Ταχύτητα σουτ" });
  const target = row.getByLabel("Στόχος");
  await target.fill("52");
  await row.getByRole("button", { name: "Αποθήκευση" }).click();
  await expect(row.getByRole("status")).toBeVisible();
  await page.reload();
  await expect(row.getByLabel("Στόχος")).toHaveValue("52.0");
  await row.getByLabel("Στόχος").fill("50");
  await row.getByRole("button", { name: "Αποθήκευση" }).click();
  await expect(row.getByRole("status")).toBeVisible();

  // Overview: target stat, comparison of two athletes
  await page.goto("/ergometrics");
  await expect(page.getByText("Στον στόχο").first()).toBeVisible();
  await page.getByLabel("Αθλήτρια").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Αναζήτηση" }).click();
  await page.getByLabel("Σύγκριση με").selectOption({ index: 2 });
  await page.getByRole("button", { name: "Αναζήτηση" }).click();
  await expect(page).toHaveURL(/vs=[0-9a-f-]{36}/);

  // Session: results coloured against targets, legend, paper sheet
  await page.getByRole("row").filter({ hasText: "Τεστ Νοεμβρίου" }).getByRole("link").first().click();
  await expect(page.locator("td[data-level=target]").first()).toBeVisible();
  await expect(page.getByLabel("Επίπεδο σε σχέση με τον στόχο")).toBeVisible();
  await page.getByRole("link", { name: "Φύλλο καταγραφής" }).click();
  await expect(page.getByRole("heading", { name: /Φύλλο καταγραφής/ })).toBeVisible();
  expect(await page.getByTestId("ergo-sheet").locator("tbody tr").count()).toBeGreaterThan(3);
  await expect(page.getByRole("button", { name: "Εκτύπωση" })).toBeVisible();
});

test("dashboard alerts and private calendar feed", async ({ page, request }) => {
  await login(page, HEAD_COACH);
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-alerts").getByRole("heading", { name: "Χρειάζονται προσοχή" })).toBeVisible();

  await page.goto("/settings");
  page.on("dialog", (d) => d.accept());
  const card = page.getByTestId("calendar-feed");
  await card.getByRole("button", { name: /Δημιουργία συνδέσμου|Νέος σύνδεσμος/ }).click();
  const url = await card.getByLabel("Σύνδεσμος ημερολογίου").inputValue();
  expect(url).toMatch(/\/calendar\/[0-9a-f]{64}\.ics$/);

  // Calendar apps fetch it without a session
  const res = await request.get(url, { headers: { cookie: "" } });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  const body = await res.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).toContain("Κορασίδες: Προπόνηση");

  // Revoking empties the feed
  await page.reload();
  await card.getByRole("button", { name: "Ανάκληση" }).click();
  await expect(card.getByRole("button", { name: "Δημιουργία συνδέσμου" })).toBeVisible();
  const after = await (await request.get(url, { headers: { cookie: "" } })).text();
  expect(after).not.toContain("BEGIN:VEVENT");
});
