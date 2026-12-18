# Cloud deployment (free plans)

**Decision:** docs/00-README.md, 2026-12-18. The club allows names and sports data online, but no athlete contact data.

**Goal:** coaches use the same data from any device: this PC, an Android phone, Isidora's iPhone. Every change is visible to everyone at once.

| Part | Service | Plan | Notes |
|---|---|---|---|
| Database, logins | Supabase | Free | EU region. Pauses after 7 days without any use (wakes when opened from the dashboard). **No automatic backups** → `npm run cloud:backup` weekly |
| Web app | Vercel | Hobby (free) | Deploys automatically on every push to `main`. Hobby is meant for non-commercial use: an amateur club's internal tool; revisit if that changes |
| Phones | — | — | Installed from the browser as a web app (no app stores) |

Steps marked **(you)** involve your accounts or passwords. Do them yourself. Never paste passwords, keys or connection strings into chats, code or git.

## 1. Supabase project (you)

1. Sign up at https://supabase.com, with GitHub or email.
2. **New project:**
   - organisation: personal (free);
   - name: `nov-polo`;
   - region: **Central EU (Frankfurt)**;
   - database password: generate one and keep it in your password manager.
3. Wait until the project is ready. Note the **project reference**: the `xxxx` in `https://xxxx.supabase.co`.

## 2. Create the database schema

In the project folder:

```powershell
npx supabase login
```

(you) Approve in the browser that opens.

```powershell
npx supabase link --project-ref <project-ref>
```

(you) Type the database password when asked.

```powershell
npx supabase db push
```

`db push` applies every migration in `supabase/migrations`. It does **not** run `seed.sql`, so no synthetic data goes online.

New hosted projects do not grant the API roles access to `public` tables by default (the local stack does). Migration `20261218000100_explicit_api_grants` grants them explicitly, so access is decided by RLS exactly as locally. Without it, users can sign in but see no data.

## 3. Copy the data (you, with the database password)

1. Make a fresh local backup: `npm run db:backup`.
2. In your own PowerShell window (the project address is read from the link of step 2; the password goes only into `PGPASSWORD`, in **single** quotes):

```powershell
$env:PGPASSWORD = '<database password>'
npm run cloud:restore -- backups/nov-local-<timestamp>.sql
Remove-Item Env:PGPASSWORD
```

Forgot the password? Reset it on the project's database settings page (`https://supabase.com/dashboard/project/<project-ref>/database/settings`).

PowerShell keeps typed commands in its history file, password included. Afterwards remove those lines:

```powershell
$p = (Get-PSReadLineOption).HistorySavePath; (Get-Content $p) | Where-Object { $_ -notmatch 'PGPASSWORD' } | Set-Content $p
```

The restore:
- refuses to run if the cloud database already has athletes;
- loads everything in one transaction;
- then runs `scripts/cloud-prepare.sql`, which:
  - disables the synthetic `@example.test` accounts (their passwords are public in `docs/development.md`);
  - turns admin MFA **on**;
  - keeps the AI assistant **off**.

Your own account keeps its password. As a club admin, you will set up an authenticator app at your first online sign-in.

## 4. Auth settings in Supabase (you)

**Authentication → Sign In / Providers:**
- Email enabled.
- **Allow new users to sign up: OFF** (invite-only).
- Minimum password length: 10.

**Authentication → URL Configuration:**
- Site URL: `https://<your-app>.vercel.app` (after step 5).
- Redirect URLs: `https://<your-app>.vercel.app/**`.

**Authentication → Emails → Templates.** Paste the three templates from `supabase/templates/`, with these subjects:

| Template | Subject |
|---|---|
| Invite (`invite.html`) | «Πρόσκληση στην πλατφόρμα ΝΟΒ Υδατοσφαίριση» |
| Magic link (`magic_link.html`) | «Σύνδεσμος σύνδεσης — ΝΟΒ Υδατοσφαίριση» |
| Reset password (`recovery.html`) | «Επαναφορά κωδικού — ΝΟΒ Υδατοσφαίριση» |

They link to `/auth/confirm`, which the app expects.

**Authentication → Multi-Factor:** TOTP enabled.

**Emails:** the built-in sender has a very low hourly limit and is meant for testing. Two people are fine to start with. For more invitations, connect a free SMTP account under **Authentication → Emails → SMTP** (for example Brevo or Resend free tiers).

## 5. Vercel (you)

1. Sign up at https://vercel.com with **GitHub**, on the Hobby plan.
2. **Add New → Project → Import** `IraklisKts/NOV`. The framework is detected as Next.js; keep the defaults.
3. **Environment Variables**, for Production:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API keys → publishable / anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API keys → secret / service_role key (**server only**; used for invitations) |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-app>.vercel.app` |
| `NEXT_PUBLIC_APP_ENV` | `production` (hides the development banner) |
| `NOV_LOCAL_REAL_DATA` | `false` |

4. **Deploy.** Then put the final address into Supabase (step 4: Site URL and Redirect URLs) and into `NEXT_PUBLIC_SITE_URL`, and redeploy.

From then on, every `git push` to `main` updates the app automatically.

## 6. First sign-in and Isidora's account

1. Open `https://<your-app>.vercel.app` on the PC.
2. Sign in with your own account and set up the authenticator app (MFA).
3. **Διαχείριση → people (`/admin/people`)**: invite Isidora with her real email, then give her the head-coach role on the Κορασίδες 2026-27. She sets her own password from the email. Nobody else ever sees it.

## 7. Install on the phones

| Phone | Steps |
|---|---|
| **Android** (Chrome) | Open the address → menu ⋮ → *Add to Home screen* / *Install app* |
| **iPhone** (Safari) | Open the address → Share → *Add to Home Screen* |

The app opens full-screen with the NOV crest and stays signed in.

## 8. Running it

- **Backups (weekly, and before big changes):**

  ```powershell
  $env:PGPASSWORD = '<database password>'
  npm run cloud:backup
  Remove-Item Env:PGPASSWORD
  ```

  Files go to `backups/` (git-ignored, real data: keep them on this PC or an encrypted drive, never in git or shared folders).
- **New migrations:**
  1. Test locally (`db:backup` → `db:migrate`).
  2. Then `npx supabase db push`.
  3. Then push the code.

  Order matters: database first, then the app.
- **Inactivity pause:** if nobody uses the app for 7 days, Supabase pauses the project. Open the dashboard and press *Restore*; data is kept.
- **The local copy** on this PC is now separate from the cloud. Enter data only in the cloud app, or the two will drift apart.
