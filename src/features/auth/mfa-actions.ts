"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/action-result";

/**
 * Starts TOTP enrollment for the signed-in user. Any earlier, never-verified
 * TOTP factor is removed first so a user can restart cleanly.
 */
export async function startTotpEnrollment(): Promise<ActionResult<{ factorId: string; qrCode: string; secret: string }>> {
  const supabase = await createClient();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return fail("unexpected");
  for (const f of factors.all ?? []) {
    if (f.factor_type === "totp" && f.status !== "verified") {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `NOV Polo ${Date.now()}` });
  if (error || !data) return fail("unexpected");
  return ok({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
}

/** Verifies a 6-digit code; on success the session is upgraded to aal2 (cookies refreshed by the server client). */
export async function verifyTotp(factorId: string, code: string): Promise<ActionResult<null>> {
  const parsed = z
    .object({ factorId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) })
    .safeParse({ factorId, code: code.replace(/\s/g, "") });
  if (!parsed.success) return fail("mfaInvalidCode");
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: parsed.data.factorId, code: parsed.data.code });
  if (error) return fail("mfaInvalidCode");
  return ok(null);
}
