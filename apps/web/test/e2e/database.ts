import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  baseDatabaseUrl,
  e2eDatabaseName,
  guardE2eDatabase,
  repositoryRoot,
} from "./env";

const psql = (database: string, statement: string) => {
  execFileSync("psql", [database, "-v", "ON_ERROR_STOP=1", "-c", statement], {
    stdio: "pipe",
  });
};

const query = (
  database: string,
  statement: string,
  variables: Record<string, string> = {}
) => {
  const args = [database, "-v", "ON_ERROR_STOP=1", "-t", "-A"];

  for (const [name, value] of Object.entries(variables)) {
    args.push("-v", `${name}=${value}`);
  }

  return execFileSync("psql", args, {
    encoding: "utf-8",
    input: `${statement}\n`,
  }).trim();
};

const urlForDatabase = (name: string) => {
  const url = new URL(baseDatabaseUrl());
  url.pathname = `/${name}`;

  return url.toString();
};

const migrationNames = () =>
  readdirSync(path.join(repositoryRoot, "packages/db/prisma/migrations"), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .toSorted();

const migrationsHash = () => {
  const hash = createHash("sha1");

  for (const name of migrationNames()) {
    const sql = readFileSync(
      path.join(
        repositoryRoot,
        "packages/db/prisma/migrations",
        name,
        "migration.sql"
      ),
      "utf-8"
    );

    hash.update(name);
    hash.update(sql);
  }

  return hash.digest("hex").slice(0, 8);
};

const templateName = () => `${e2eDatabaseName}_tpl_${migrationsHash()}`;

const assertSafeIdentifier = (name: string) => {
  if (!/^[a-z][a-z0-9_]*$/u.test(name)) {
    throw new Error(`Refuse to use unsafe database name: ${name}`);
  }
};

const databaseExists = (base: string, name: string) => {
  assertSafeIdentifier(name);

  return (
    query(base, "SELECT 1 FROM pg_database WHERE datname = :'target'", {
      target: name,
    }) === "1"
  );
};

const templateIsMigrated = (name: string) => {
  try {
    const applied = query(
      urlForDatabase(name),
      "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL"
    );

    return Number(applied) === migrationNames().length;
  } catch {
    return false;
  }
};

const dropDatabase = (base: string, name: string) => {
  psql(base, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
};

const dropStaleTemplates = (base: string, keep: string) => {
  assertSafeIdentifier(e2eDatabaseName);
  assertSafeIdentifier(keep);

  const names = query(
    base,
    "SELECT datname FROM pg_database WHERE starts_with(datname, :'prefix')",
    { prefix: `${e2eDatabaseName}_tpl_` }
  )
    .split("\n")
    .filter((name) => name !== "" && name !== keep);

  for (const name of names) {
    dropDatabase(base, name);
  }
};

const migrate = (name: string) => {
  const url = guardE2eDatabase(urlForDatabase(name));

  execFileSync("bunx", ["prisma", "migrate", "deploy"], {
    cwd: path.join(repositoryRoot, "packages/db"),
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
};

export const prepareE2eDatabase = () => {
  guardE2eDatabase();

  const base = baseDatabaseUrl();
  const template = templateName();

  guardE2eDatabase(urlForDatabase(template));

  if (!databaseExists(base, template) || !templateIsMigrated(template)) {
    dropDatabase(base, template);
    psql(base, `CREATE DATABASE "${template}"`);
    migrate(template);
  }

  dropStaleTemplates(base, template);

  dropDatabase(base, e2eDatabaseName);

  psql(base, `CREATE DATABASE "${e2eDatabaseName}" TEMPLATE "${template}"`);
};
