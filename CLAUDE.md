@AGENTS.md

# Project conventions (NOV water polo platform)

- Read `docs/00-README.md` (decisions log) and `docs/development.md` before changing behaviour.
- **Synthetic data only.** Never add real athlete data, real emails or credentials. Seed accounts use `@example.test`.
- **Data minimisation:** athletes have only name, surname, date of birth, position, cap number, status (+ team/season assignment). Adding a field needs a club decision.
- **Security lives in the database.** Every table: RLS on, per-command policies, pgTAP tests in `supabase/tests`. App code uses the user's session (`@/lib/supabase/server`). The service-role client (`@/lib/supabase/admin`) is restricted by ESLint to admin server actions.
- **No hardcoded rules:** competition rules and age eligibility come from the `competitions` table.
- **No hardcoded UI text:** add keys to both `messages/el.json` and `messages/en.json`. Greek is the default. Avoid CSS uppercase on Greek text.
- Next.js 16: `cacheComponents` is off on purpose (ADR 0014); middleware is `src/proxy.ts`.
- Feature folders: `src/features/<x>/{components,server/{queries,actions}.ts,domain,schemas.ts}`. Server actions return `ActionResult` with translation-key errors.
- After a migration: `npm run db:reset && npm run db:types && npm run check`.
