// Loads a local backup (npm run db:backup) into the EMPTY cloud database, then runs
// scripts/cloud-prepare.sql (disables synthetic accounts, production settings) — all in one
// transaction: either everything is loaded or nothing is.
//
// Run it yourself, in your own terminal (the connection string contains the database password):
//   $env:SUPABASE_DB_URL = "<Session pooler connection string from the Supabase dashboard>"
//   npm run cloud:restore -- backups/nov-local-<timestamp>.sql
//
// The cloud schema must already exist (npx supabase db push). Uses psql from the local
// Supabase Docker container, so Docker must be running.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const file = process.argv[2];
const url = process.env.SUPABASE_DB_URL;
if (!file || !existsSync(file) || !url) {
  console.error("Usage: set SUPABASE_DB_URL, then npm run cloud:restore -- backups/<file>.sql");
  process.exit(1);
}
if (/127\.0\.0\.1|localhost/.test(url)) {
  console.error("SUPABASE_DB_URL points to the local database. Use the cloud connection string.");
  process.exit(1);
}

const psql = (args, input) =>
  execFileSync("docker", ["exec", "-i", "supabase_db_nov-polo", "psql", url, "-v", "ON_ERROR_STOP=1", ...args], {
    input,
    stdio: [input ? "pipe" : "ignore", "pipe", "inherit"],
    maxBuffer: 1 << 30,
  }).toString();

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
