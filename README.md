# ΝΟΒ Υδατοσφαίριση — Water Polo Management & Performance Platform

Platform for the water polo department of the Nautical Club of Vouliagmeni (NOV). Pilot: the **Κορασίδες** team.

> ⚠️ **Synthetic data only.** No real athlete data may be entered until the club formally approves the processing of athlete data. Do not deploy with real data or enable public access.

- **Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui-style components · next-intl (Greek default, English) · Supabase (PostgreSQL, Auth, RLS) · React Hook Form + Zod · Vitest · pgTAP
- **Design documents:** [docs/00-README.md](docs/00-README.md)
- **Local setup & synthetic accounts:** [docs/development.md](docs/development.md)

## Quick start

```powershell
npm install
npx supabase start
Copy-Item .env.example .env.local   # then fill keys from: npx supabase status -o env
npm run dev
```

## Phase 1 so far

Authentication (invite-only), role-based permissions enforced by Row Level Security, club/team/season administration, athlete management (minimised data), training calendar with recurring sessions and attendance, matches with configurable competition rules and basic match preparation, and a dashboard. See [docs/07-mvp-and-roadmap.md](docs/07-mvp-and-roadmap.md#1a-implementation-status-2-december-2026) for status.
