import { ADMIN } from "./support/accounts";

/**
 * Prepares repeatable runs on the LOCAL synthetic database:
 *  - removes MFA factors of the synthetic club admin;
 *  - resets live-tracking data of the seeded match "Αγωνιστική 6" (used by
 *    live-match.spec.ts) so kick-off and recording start from scratch.
 * Uses the LOCAL service-role key via plain fetch (Auth admin + REST APIs);
 * refuses non-local Supabase URLs.
 */
export default async function globalSetup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) {
    throw new Error(`E2E tests only run against a local Supabase (got "${url}").`);
  }
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY missing (see docs/development.md).");

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const api = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${url}/auth/v1/admin${path}`, { ...init, headers });
    if (!res.ok) throw new Error(`Auth admin API ${path}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };

  const { users } = (await api("/users?per_page=200")) as { users: { id: string; email: string }[] };
  const user = users.find((u) => u.email === ADMIN.email);
  if (!user) throw new Error("Synthetic admin not found — run `npm run db:reset`.");

  const factors = (await api(`/users/${user.id}/factors`)) as { id: string }[];
  for (const f of factors ?? []) {
    await api(`/users/${user.id}/factors/${f.id}`, { method: "DELETE" });
  }

  const rest = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${url}/rest/v1${path}`, {
      ...init,
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
    });
    if (!res.ok) throw new Error(`REST ${path}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  const matches = (await rest(`/matches?round_label=eq.${encodeURIComponent("Αγωνιστική 6")}&select=id`)) as { id: string }[];
  for (const m of matches) {
    await rest(`/match_events?match_id=eq.${m.id}`, { method: "DELETE" });
    await rest(`/match_roster?match_id=eq.${m.id}`, { method: "DELETE" });
    await rest(`/match_plans?match_id=eq.${m.id}&version_no=gt.1`, { method: "DELETE" });
    await rest(`/matches?id=eq.${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "scheduled",
        stats_status: "not_tracked",
        tracking_level: "none",
        own_score: null,
        opponent_score: null,
        period_scores: null,
      }),
    });
  }
}
