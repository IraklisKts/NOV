import { expect, test } from "@playwright/test";
import { ADMIN, login } from "./support/accounts";

/**
 * Admin MFA is a platform switch (platform_settings.require_admin_mfa), OFF in
 * the pilot. With the switch off, a club admin signs in with a password only and
 * gets admin access. Enforcement with the switch ON is covered by
 * supabase/tests/mfa.test.sql.
 */
test("club admin signs in without a second factor while MFA is switched off", async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: "Διαχείριση" }).first()).toBeVisible();
  await page.goto("/admin/audit");
  await expect(page.getByRole("table")).toBeVisible();
});
