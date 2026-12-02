import { expect, test } from "@playwright/test";
import { ASSISTANT, HEAD_COACH, login, logout } from "./support/accounts";

test("tactical board: preset, arrows → animated move, frames, timeline, save, duplicate, free practice", async ({ page }) => {
  test.setTimeout(150_000);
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

  // "Move along arrows" without arrows explains what to do
  await page.getByRole("button", { name: "Κίνηση από βέλη" }).click();
  await expect(page.getByText("Σχεδιάστε πρώτα βέλη κίνησης ή πάσας", { exact: false })).toBeVisible();

  // Draw a pass arrow, then undo / redo it. Pick the tool first: clicking it scrolls the page.
  await page.getByRole("button", { name: "Πάσα" }).click();
  await canvas.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.15);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.4, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText("Μη αποθηκευμένες αλλαγές")).toBeVisible();
  await page.getByRole("button", { name: "Αναίρεση" }).click();
  await page.getByRole("button", { name: "Επανάληψη" }).click();

  // Arrows → next frame, animated; ends on frame 2
  await page.getByRole("button", { name: "Κίνηση από βέλη" }).click();
  await expect(page.getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-current", "step", { timeout: 10_000 });

  // Add a third frame with a caption
  await page.getByRole("button", { name: "Νέο καρέ" }).click();
  await expect(page.getByRole("button", { name: "3", exact: true })).toHaveAttribute("aria-current", "step");
  await page.getByLabel("Λεζάντα καρέ").fill("Σουτ από την 4");

  // Timeline: scrub to the start → frame 1
  await page.getByLabel("Χρονολόγιο").fill("0");
  await expect(page.getByText("0.0 / 3.0 δ")).toBeVisible();

  await page.getByRole("button", { name: "Αποθήκευση" }).click();
  await expect(page.getByText("Αποθηκεύτηκε")).toBeVisible();

  // Persisted after reload; playback runs to the last frame
  await page.goto(url);
  await page.getByRole("button", { name: "3", exact: true }).click();
  await expect(page.getByLabel("Λεζάντα καρέ")).toHaveValue("Σουτ από την 4");
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "Αναπαραγωγή", exact: true }).click();
  await expect(page.getByRole("button", { name: "3", exact: true })).toHaveAttribute("aria-current", "step", { timeout: 10_000 });

  // Duplicate creates a private copy and opens it
  await page.getByRole("button", { name: "Αντίγραφο" }).click();
  await expect(page).not.toHaveURL(url);
  await expect(page.getByLabel("Όνομα συστήματος")).toHaveValue(`${name} (αντίγραφο)`);

  // Animated previews on the list
  await page.goto("/tactics");
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await expect(page.locator(`svg[aria-label="${name}"]`)).toBeVisible();

  // Another coach: free practice (can move/draw), cannot save the original
  await logout(page);
  await login(page, ASSISTANT);
  await page.goto(url);
  await expect(page.getByText("Ελεύθερη εξάσκηση", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Αποθήκευση" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Πάσα" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Αντίγραφο" })).toBeVisible();
});
