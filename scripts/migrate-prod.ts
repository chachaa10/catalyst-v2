import { spawnSync } from "node:child_process";
import path from "node:path";

import { resolveProdDatabaseUrl } from "./prod-database";

const dbDir = path.join(import.meta.dirname, "..", "packages", "db");
const command = "db:migrate:prod";

// Neon recommends a direct connection for schema migrations. Pooled
// connections can fail on session state and prepared statements.
const { host, url } = resolveProdDatabaseUrl(command, [
  "DATABASE_URL_UNPOOLED",
  "DATABASE_URL",
]);

console.log(`Applying migrations to ${host}.`);

const result = spawnSync("bunx", ["prisma", "migrate", "deploy"], {
  cwd: dbDir,
  env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
  shell: process.platform === "win32",
  stdio: "inherit",
});

process.exit(result.status ?? 1);
