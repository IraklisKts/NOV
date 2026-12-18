// Backs up the CLOUD database (accounts + app data) to backups/nov-cloud-<timestamp>.sql
// (git-ignored; real athlete data — never commit or upload these files).
// The free Supabase plan has no automatic backups, so run this regularly (e.g. weekly).
//
//   $env:PGPASSWORD = "<database password>"
//   npm run cloud:backup
//   Remove-Item Env:PGPASSWORD
// (address of the linked project from supabase/.temp/pooler-url; SUPABASE_DB_URL overrides it)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";

const linked = "supabase/.temp/pooler-url";
let url = process.env.SUPABASE_DB_URL ?? (existsSync(linked) ? readFileSync(linked, "utf8").trim() : null);
if (!url) {
  console.error("Run `npx supabase link` first (or set SUPABASE_DB_URL).");
  process.exit(1);
}
if (process.env.PGPASSWORD && !process.env.SUPABASE_DB_URL) {
  // supabase db dump needs the password inside the URL
  url = url.replace(/^(postgres(?:ql)?:\/\/[^@/]+)@/, (_, who) => `${who}:${encodeURIComponent(process.env.PGPASSWORD)}@`);
}
mkdirSync("backups", { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const file = `backups/nov-cloud-${stamp}.sql`;
execFileSync(
  "npx",
  ["supabase", "db", "dump", "--db-url", url, "--data-only", "--use-copy", "--schema", "auth,public", "-f", file],
  { stdio: "inherit", shell: process.platform === "win32" },
);
console.log(`Cloud backup written to ${file}`);
