// Backs up the CLOUD database (accounts + app data) to backups/nov-cloud-<timestamp>.sql
// (git-ignored; real athlete data — never commit or upload these files).
// The free Supabase plan has no automatic backups, so run this regularly (e.g. weekly).
//
//   $env:SUPABASE_DB_URL = "<Session pooler connection string>"
//   npm run cloud:backup
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("Set SUPABASE_DB_URL to the cloud connection string first.");
  process.exit(1);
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
