import { expect, test, type Page } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";
import { mondayIn } from "./support/dates";

async function openUpcomingSession(page: Page, index: number) {
  await page.goto(`/training?week=${mondayIn(2)}`);
  await page.getByRole("link").filter({ hasText: "Προγραμματισμένη" }).nth(index).click();
  await expect(page).toHaveURL(/\/training\/[0-9a-f-]{36}$/);
  await page.getByRole("tab", { name: /Πλάνο/ }).click();
}

test("training planner: build a session plan, save as template, apply elsewhere", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);
  await openUpcomingSession(page, 0);

  // Start from an empty plan (keeps the test repeatable)
  const remove = page.getByRole("button", { name: "Αφαίρεση ενότητας" });
  while ((await remove.count()) > 0) await remove.first().click();

  // Build a two-block plan, one block linked to a drill
  await page.getByRole("button", { name: "Προσθήκη ενότητας" }).click();
  await page.getByLabel("Τίτλος 1").fill("Ζέσταμα");
  await page.getByLabel("Λεπτά 1").fill("20");
  await page.getByRole("button", { name: "Προσθήκη ενότητας" }).click();
  await page.getByLabel("Άσκηση 2").selectOption({ label: "Αντεπίθεση 3v2" });
  await expect(page.getByLabel("Τίτλος 2")).toHaveValue("Αντεπίθεση 3v2");
  await page.getByLabel("Λεπτά 2").fill("110");
  await expect(page.getByText("Το πλάνο ξεπερνά τη διάρκεια της προπόνησης κατά 10′.")).toBeVisible();
  await page.getByLabel("Λεπτά 2").fill("30");
  await expect(page.getByText("Σύνολο: 50′")).toBeVisible();
  await page.getByRole("button", { name: "Αποθήκευση", exact: true }).click();
  await expect(page.getByText("Αποθηκεύτηκε")).toBeVisible();

  // Persisted
  await page.reload();
  await expect(page.getByLabel("Τίτλος 1")).toHaveValue("Ζέσταμα");
  await expect(page.getByLabel("Τίτλος 2")).toHaveValue("Αντεπίθεση 3v2");

  // Save as template (name via prompt)
  const templateName = `E2E πρότυπο ${Date.now()}`;
  page.once("dialog", (d) => d.accept(templateName));
  await page.getByRole("button", { name: "Αποθήκευση ως πρότυπο" }).click();
  await expect(page.getByText("Το πρότυπο αποθηκεύτηκε.")).toBeVisible();

  // Apply it to the next session
  await openUpcomingSession(page, 1);
  await page.getByLabel("Εφαρμογή προτύπου").selectOption({ label: templateName });
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Εφαρμογή προτύπου" }).click();
  await expect(page.getByLabel("Τίτλος 2")).toHaveValue("Αντεπίθεση 3v2");
  await expect(page.getByText("Σύνολο: 50′")).toBeVisible();

  // Template listed
  await page.goto("/training/plans");
  await expect(page.getByRole("link", { name: templateName })).toBeVisible();
});
