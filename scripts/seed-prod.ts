import { spawnSync } from "node:child_process";
import path from "node:path";

import { resolveProdDatabaseUrl } from "./prod-database";

const dbDir = path.join(import.meta.dirname, "..", "packages", "db");
const command = "db:seed:prod";

// The seed empties every table, then rebuilds the reference data. It uses the
// pooled URL, which is the URL that the application uses at runtime.
const { host, url } = resolveProdDatabaseUrl(command, [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
]);

console.log(`Seeding production on ${host}.`);

// The seed script refuses a target that does not match NEON_BRANCH. This
// command already proved that the URL is a production host, so it declares
// the target itself instead of trusting a variable in the env file.
const result = spawnSync(
  "bun",
  ["prisma/seed.ts", "--prod", ...process.argv.slice(2)],
  {
    cwd: dbDir,
    env: {
      ...process.env,
      DATABASE_URL: url,
      DATABASE_URL_UNPOOLED: url,
      NEON_BRANCH: "production",
    },
    shell: process.platform === "win32",
    stdio: "inherit",
  }
);

process.exit(result.status ?? 1);
