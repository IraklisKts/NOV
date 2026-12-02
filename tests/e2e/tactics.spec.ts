import { expect, test } from "@playwright/test";
import { HEAD_COACH, login } from "./support/accounts";

test("tactical board: create from preset, draw, add frame, save, duplicate", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, HEAD_COACH);
  const name = `E2E 6v5 ${Date.now()}`;

  await page.goto("/tactics/new");
  await page.getByLabel("Όνομα συστήματος").fill(name);
  await page.getByLabel("Κατάσταση").selectOption("man_up_6v5");
  await page.getByRole("button", { name: "Δημιουργία και άνοιγμα πίνακα" }).click();
  await expect(page).toHaveURL(/\/tactics\/[0-9a-f-]{36}$/);
  const url = page.url();

  const canvas = page.locator("canvas").last();
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;

  // Draw a pass arrow across the pool
  await page.getByRole("button", { name: "Πάσα" }).click();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.6, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText("Μη αποθηκευμένες αλλαγές")).toBeVisible();

  // Undo / redo
  await page.getByRole("button", { name: "Αναίρεση" }).click();
  await expect(page.getByRole("button", { name: "Επανάληψη" })).toBeEnabled();
  await page.getByRole("button", { name: "Επανάληψη" }).click();

  // Second frame, then save
  await page.getByRole("button", { name: "Νέο καρέ" }).click();
  await expect(page.getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-current", "step");
  await page.getByLabel("Λεζάντα καρέ").fill("Πάσα στο κέντρο");
  await page.getByRole("button", { name: "Αποθήκευση" }).click();
  await expect(page.getByText("Αποθηκεύτηκε")).toBeVisible();

  // Persisted after reload
  await page.goto(url);
  await expect(page.getByRole("button", { name: "2", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByLabel("Λεζάντα καρέ")).toHaveValue("Πάσα στο κέντρο");
  await expect(page.getByRole("button", { name: "Αναπαραγωγή" })).toBeEnabled();

  // Duplicate creates a private copy and opens it
  await page.getByRole("button", { name: "Αντίγραφο" }).click();
  await expect(page).not.toHaveURL(url);
  await expect(page.getByLabel("Όνομα συστήματος")).toHaveValue(`${name} (αντίγραφο)`);

  await page.goto("/tactics");
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: `${name} (αντίγραφο)` })).toBeVisible();
});
