import { ADMIN } from "./support/accounts";

/**
 * Removes MFA factors of the synthetic club admin so the enrolment flow can be
 * tested on every run. Uses the LOCAL service-role key via the Auth admin REST
 * API (plain fetch, no realtime client); refuses non-local Supabase URLs.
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
}
