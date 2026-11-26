/**
 * One fresh e2e database per run. The database holds only seed rows, so a run
 * starts from the same state every time.
 */
import { execFileSync } from "node:child_process";

import {
  baseDatabaseUrl,
  e2eDatabaseName,
  e2eDatabaseUrl,
  guardE2eDatabase,
  repositoryRoot,
} from "./env";

const psql = (database: string, statement: string): void => {
  execFileSync("psql", [database, "-v", "ON_ERROR_STOP=1", "-c", statement], {
    stdio: "pipe",
  });
};

/** Drop and create the e2e database. The guard stops any other name. */
export const createDatabase = (): void => {
  const base = baseDatabaseUrl();
  guardE2eDatabase();
  psql(base, `DROP DATABASE IF EXISTS "${e2eDatabaseName}" WITH (FORCE)`);
  psql(base, `CREATE DATABASE "${e2eDatabaseName}"`);
};

export const migrate = (): void => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  execFileSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd: `${repositoryRoot}/packages/db`,
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
};

export const seed = (): void => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  execFileSync("bun", [`${import.meta.dirname}/seed.ts`], {
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
};

export const prepareE2eDatabase = (): void => {
  createDatabase();
  migrate();
  seed();
};
