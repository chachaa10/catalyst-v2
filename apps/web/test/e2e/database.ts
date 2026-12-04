import { execFileSync } from "node:child_process";

import {
  baseDatabaseUrl,
  e2eDatabaseName,
  e2eDatabaseUrl,
  guardE2eDatabase,
  repositoryRoot,
} from "./env";

const psql = (database: string, statement: string) => {
  execFileSync("psql", [database, "-v", "ON_ERROR_STOP=1", "-c", statement], {
    stdio: "pipe",
  });
};

export const createDatabase = () => {
  const base = baseDatabaseUrl();
  guardE2eDatabase();
  psql(base, `DROP DATABASE IF EXISTS "${e2eDatabaseName}" WITH (FORCE)`);
  psql(base, `CREATE DATABASE "${e2eDatabaseName}"`);
};

export const migrate = () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  execFileSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd: `${repositoryRoot}/packages/db`,
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
};

export const seed = () => {
  const url = guardE2eDatabase(e2eDatabaseUrl());
  execFileSync("bun", [`${import.meta.dirname}/seed.ts`], {
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
};

export const prepareE2eDatabase = () => {
  createDatabase();
  migrate();
  seed();
};
