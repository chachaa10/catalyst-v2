import { execFileSync } from "node:child_process";
import path from "node:path";

import {
  databaseUrl,
  repositoryRoot,
  testDatabaseName,
  testDatabaseUrl,
} from "./env";

/**
 * Create the test database and apply the migrations, once for the whole run.
 * The suite never touches the development database.
 */
export default function setup(): void {
  const url = testDatabaseUrl();
  const base = databaseUrl();

  try {
    execFileSync(
      "psql",
      [
        base,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `CREATE DATABASE "${testDatabaseName}"`,
      ],
      { stdio: "pipe" }
    );
  } catch (error) {
    // The database is there from an earlier run.
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("already exists")) {
      throw error;
    }
  }

  execFileSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd: path.resolve(repositoryRoot, "packages/db"),
    // prisma.config.ts prefers the unpooled URL. Point both at the test database.
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "pipe",
  });
}
