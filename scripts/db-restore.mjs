// Restores a backup made with `npm run db:backup` into a freshly migrated, EMPTY local database.
//   npm run db:restore -- backups/nov-local-<timestamp>.sql
// It runs `supabase db reset --no-seed` first, so whatever is in the database now is replaced.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error("Usage: npm run db:restore -- backups/<file>.sql");
  process.exit(1);
}
const win = process.platform === "win32";
execFileSync("npx", ["supabase", "db", "reset", "--no-seed"], { stdio: "inherit", shell: win });

// Rows the migrations insert themselves are replaced by the backed-up ones.
const sql = `begin;\ntruncate public.platform_settings;\n${readFileSync(file, "utf8")}\ncommit;\n`;
execFileSync(
  "docker",
  ["exec", "-i", "supabase_db_nov-polo", "psql", "-U", "postgres", "-d", "postgres", "-q", "-v", "ON_ERROR_STOP=1"],
  {
    input: sql,
    stdio: ["pipe", "inherit", "inherit"],
    maxBuffer: 1 << 30,
  },
);
console.log(`Restored ${file}`);
