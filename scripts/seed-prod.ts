import { spawnSync } from "node:child_process";
import path from "node:path";

import { resolveProdDatabaseUrl } from "./prod-database";

const dbDir = path.join(import.meta.dirname, "..", "packages", "db");
const seedScript = path.join("prisma", "seed-prod.ts");
const args = process.argv.slice(2);
const command = args.includes("--many")
  ? "db:seed:many:prod"
  : args.includes("--minimum")
    ? "db:seed:minimum:prod"
    : "db:seed:prod";

const { host, url } = resolveProdDatabaseUrl(command, [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
]);

console.log(`Seeding production on ${host}.`);

const result = spawnSync("bun", [seedScript, ...args], {
  cwd: dbDir,
  env: {
    ...process.env,
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
    NEON_BRANCH: "production",
  },
  shell: process.platform === "win32",
  stdio: "inherit",
});

process.exit(result.status ?? 1);
