import { expect, test, type Page } from "@playwright/test";
import { ADMIN, login, logout } from "./support/accounts";
import { totp } from "./support/totp";

/** Returns a code from a fresh 30 s window (Supabase rejects re-used codes). */
async function freshCode(secret: string, previous?: string): Promise<string> {
  let code = totp(secret);
  while (code === previous) {
    await new Promise((r) => setTimeout(r, 1000));
    code = totp(secret);
  }
  return code;
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel("Κωδικός 6 ψηφίων").fill(code);
  await page.getByRole("button", { name: "Επιβεβαίωση" }).click();
}

test("club admin must enrol and use a second factor before getting admin access", async ({ page }) => {
  test.setTimeout(120_000);

  // 1) Password only → forced to MFA enrolment; app pages redirect back there.
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/auth\/mfa/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/auth\/mfa/);

  // 2) Enrol: read the key, a wrong code is rejected, the right one is accepted.
  await page.goto("/auth/mfa");
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await enterCode(page, "000000");
  await expect(page.getByText("Λάθος ή ληγμένος κωδικός", { exact: false })).toBeVisible();
  const first = await freshCode(secret);
  await enterCode(page, first);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: "Διαχείριση" }).first()).toBeVisible();
  await page.goto("/admin/audit");
  await expect(page.getByRole("table")).toBeVisible();

  // 3) New sign-in → asked for a code (no new enrolment), then admin again.
  await logout(page);
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/auth\/mfa/);
  await expect(page.getByRole("heading", { name: "Επαλήθευση δύο βημάτων" })).toBeVisible();
  await expect(page.getByTestId("totp-secret")).toHaveCount(0);
  await enterCode(page, await freshCode(secret, first));
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: "Διαχείριση" }).first()).toBeVisible();
});
