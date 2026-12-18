// Loads a local backup (npm run db:backup) into the EMPTY cloud database, then runs
// scripts/cloud-prepare.sql (disables synthetic accounts, production settings) — all in one
// transaction: either everything is loaded or nothing is.
//
// Run it yourself, in your own terminal, after `npx supabase link` (the address of the linked
// project is read from supabase/.temp/pooler-url; the password is passed only through PGPASSWORD):
//   $env:PGPASSWORD = "<database password>"
//   npm run cloud:restore -- backups/nov-local-<timestamp>.sql
//   Remove-Item Env:PGPASSWORD
// SUPABASE_DB_URL may be set instead to use another connection string.
//
// The cloud schema must already exist (npx supabase db push). Uses psql from the local
// Supabase Docker container, so Docker must be running.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const linked = "supabase/.temp/pooler-url";

const file = process.argv[2];
const url = process.env.SUPABASE_DB_URL ?? (existsSync(linked) ? readFileSync(linked, "utf8").trim() : null);
if (!file || !existsSync(file) || !url) {
  console.error("Usage: run `npx supabase link` first, set $env:PGPASSWORD, then npm run cloud:restore -- backups/<file>.sql");
  process.exit(1);
}
if (!process.env.PGPASSWORD && !/:[^@/]+@/.test(url.replace(/^postgres(ql)?:\/\//, ""))) {
  console.error('Set the database password first:  $env:PGPASSWORD = "<database password>"');
  process.exit(1);
}
if (/127\.0\.0\.1|localhost/.test(url)) {
  console.error("SUPABASE_DB_URL points to the local database. Use the cloud connection string.");
  process.exit(1);
}

const psql = (args, input) =>
  execFileSync(
    "docker",
    ["exec", "-i", "-e", "PGPASSWORD", "supabase_db_nov-polo", "psql", url, "-v", "ON_ERROR_STOP=1", ...args],
    {
      input,
      stdio: [input ? "pipe" : "ignore", "pipe", "inherit"],
      maxBuffer: 1 << 30,
    },
  ).toString();

// Safety: never load over existing data
const existing = Number(psql(["-tAc", "select count(*) from public.athletes"]).trim());
if (existing > 0) {
  console.error(`The cloud database already has ${existing} athletes. Nothing was changed.`);
  process.exit(1);
}

const sql = [
  "begin;",
  "truncate public.platform_settings;",
  readFileSync(file, "utf8"),
  readFileSync("scripts/cloud-prepare.sql", "utf8"),
  "commit;",
].join("\n");
process.stdout.write(psql(["-q"], sql));
console.log(`Loaded ${file} into the cloud database.`);
