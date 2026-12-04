// Dumps the data of the local database to backups/<timestamp>.sql (git-ignored).
// Covers the auth (accounts) and public (app) schemas. Run before anything that could wipe the database, e.g. `npm run db:reset`.
// Restore: npm run db:reset, then
//   docker exec -i supabase_db_nov-polo psql -U postgres -d postgres < backups/<file>.sql
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

mkdirSync("backups", { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const file = `backups/nov-local-${stamp}.sql`;
execFileSync("npx", ["supabase", "db", "dump", "--local", "--data-only", "--use-copy", "--schema", "auth,public", "-f", file], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
console.log(`Backup written to ${file}`);
