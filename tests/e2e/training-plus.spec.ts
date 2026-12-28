import { expect, test } from "@playwright/test";
import { shiftDate } from "@/lib/dates";
import { HEAD_COACH, login } from "./support/accounts";
import { mondayIn } from "./support/dates";

test("training: focus areas, rating, copy week, session mode, load and attendance report", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);

  // New session with focus areas, on a Wednesday (the seeded series has none)
  await page.goto("/training/new");
  await page
    .getByLabel("Ημερομηνία")
    .first()
    .fill(shiftDate(mondayIn(4), 2));
  await page.getByText("Περισσότερες λεπτομέρειες").click();
  await page.getByRole("button", { name: "Σουτ" }).click();
  await page.getByRole("button", { name: "Τακτική" }).click();
  await expect(page.getByRole("button", { name: "Σουτ" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Ένταση / κόπωση (1–10)").selectOption("4");
  await page.getByRole("button", { name: "Δημιουργία" }).click();
  await expect(page).toHaveURL(/\/training\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Ένταση / κόπωση (1–10):")).toBeVisible();

  // Rate a past session
  await page.goto("/training?week=2026-11-23");
  await expect(page.getByText(/προπονήσεις · \d+′ συνολικά/)).toBeVisible();
  await page.getByRole("link", { name: /18:00/ }).first().click();
  await page.getByRole("tab", { name: /Κλείσιμο/ }).click();
  // Choosing the current rating again clears it: start from another one, so a second run works too
  await page.getByRole("radio", { name: "3 από 5" }).click();
  await page.getByRole("radio", { name: "4 από 5" }).click();
  await expect(page.getByText("Πολύ καλή")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "4 από 5" })).toHaveAttribute("aria-checked", "true");

  // Copy a week (with its plans) four weeks ahead
  const sessions = page.getByRole("link", { name: /18:00/ });
  await page.goto(`/training?week=${mondayIn(8)}`);
  await expect(sessions.first()).toBeVisible();
  const before = await sessions.count();
  await page.goto(`/training?week=${mondayIn(4)}`);
  await expect(sessions.first()).toBeVisible();
  const copied = await sessions.count();
  await page.getByRole("button", { name: "Αντιγραφή εβδομάδας" }).click();
  await page.getByLabel("Αντιγραφή στην εβδομάδα").selectOption(mondayIn(8));
  await page.getByRole("button", { name: "Αντιγραφή", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(/Αντιγράφηκ/);
  await page.goto(`/training?week=${mondayIn(8)}`);
  await expect(sessions).toHaveCount(before + copied);

  // Session mode on an upcoming session with a plan
  await page.goto("/dashboard");
  await page
    .getByRole("link", { name: /· 18:00–20:00/ })
    .first()
    .click();
  await page.getByRole("link", { name: "Έναρξη στην πισίνα" }).click();
  await expect(page.getByRole("timer")).toHaveText("15:00");
  await page.getByRole("button", { name: "Έναρξη" }).click();
  await expect(page.getByRole("timer")).not.toHaveText("15:00");
  await page.getByRole("button", { name: "Επόμενη ενότητα" }).click();
  await expect(page.getByText("Ενότητα 2 από 6")).toBeVisible();

  // Load and attendance report
  await page.goto("/training/load");
  await expect(page.getByRole("heading", { name: "Εβδομαδιαίος φόρτος" })).toBeVisible();
  await page.getByRole("link", { name: "Αναφορά παρουσιών" }).click();
  await expect(page.getByRole("heading", { name: "Ανά αθλήτρια" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Δανάη Αλεξίου/ })).toBeVisible();
});
