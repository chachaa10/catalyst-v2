import { spawnSync } from "node:child_process";
import path from "node:path";

import { resolveProdDatabaseUrl } from "./prod-database";

const dbDir = path.join(import.meta.dirname, "..", "packages", "db");
const command = "db:migrate:prod";

const { host, url } = resolveProdDatabaseUrl(command, [
  "DATABASE_URL_UNPOOLED",
  "DATABASE_URL",
]);

console.log(`Applying migrations to ${host}.`);

const preBaseline = spawnSync("bun", ["scripts/apply-pre-baseline.ts"], {
  cwd: dbDir,
  env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  shell: process.platform === "win32",
  stdio: "inherit",
});

if (preBaseline.status !== 0) {
  process.exit(preBaseline.status);
}

const result = spawnSync("bunx", ["prisma", "db", "migrate"], {
  cwd: dbDir,
  env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  shell: process.platform === "win32",
  stdio: "inherit",
});

if (result.status !== 0) {
  process.exit(result.status);
}

const handSql = spawnSync("bun", ["scripts/apply-hand-sql.ts"], {
  cwd: dbDir,
  env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  shell: process.platform === "win32",
  stdio: "inherit",
});

process.exit(handSql.status ?? 1);
