import { execFileSync } from "node:child_process";
import path from "node:path";

import {
  databaseUrl,
  repositoryRoot,
  testDatabaseUrl,
  testSchema,
} from "./env";

/**
 * Create the test schema and apply the migrations once for the whole run.
 * The suite never touches the public schema.
 */
export default function setup(): void {
  const url = testDatabaseUrl();
  const base = databaseUrl();

  execFileSync(
    "psql",
    [
      base,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `CREATE SCHEMA IF NOT EXISTS "${testSchema}"`,
    ],
    { stdio: "pipe" }
  );

  execFileSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd: path.resolve(repositoryRoot, "packages/db"),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
