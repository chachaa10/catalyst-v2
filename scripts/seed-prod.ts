import { spawnSync } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import { resolveProdDatabaseUrl } from "./prod-database";

const dbDir = path.join(import.meta.dirname, "..", "packages", "db");
const seedScript = path.join("prisma", "seed-prod.ts");
const args = process.argv.slice(2);
let command = "db:seed:prod";

if (args.includes("--many")) {
  command = "db:seed:many:prod";
} else if (args.includes("--minimum")) {
  command = "db:seed:minimum:prod";
}

const { host, url } = resolveProdDatabaseUrl(command, [
  "DATABASE_URL_UNPOOLED",
  "DATABASE_URL",
]);

if (!args.includes("--check-target")) {
  const readline = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const answer = await readline.question(
      `${command} will replace all data on ${host}. Type "yes" to continue: `
    );

    if (answer.trim().toLowerCase() !== "yes") {
      console.error(`${command}: cancelled.`);
      process.exit(1);
    }
  } finally {
    readline.close();
  }
}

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
