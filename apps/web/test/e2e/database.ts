import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { Schema } from "effect";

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

const migrationFiles = () => {
  const dir = path.join(repositoryRoot, "packages/db/prisma/migrations8/app");

  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d/u.test(entry.name))
    .map((entry) => path.join(dir, entry.name, "migration.ts"))
    .toSorted();
};

const migrationsHash = () => {
  const hash = createHash("sha1");

  for (const file of [
    ...migrationFiles(),
    path.join(repositoryRoot, "packages/db/prisma/contract.prisma"),
    path.join(repositoryRoot, "packages/db/prisma/pre-baseline.sql"),
    path.join(repositoryRoot, "packages/db/prisma/hand-sql.sql"),
  ]) {
    hash.update(file);
    hash.update(readFileSync(file, "utf-8"));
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
    const signed = query(
      urlForDatabase(name),
      "SELECT core_hash FROM prisma.signatures WHERE space = 'app'"
    );

    const ref = Schema.decodeUnknownSync(
      Schema.Struct({ hash: Schema.String })
    )(
      JSON.parse(
        readFileSync(
          path.join(
            repositoryRoot,
            "packages/db/prisma/migrations8/app/refs/db.json"
          ),
          "utf-8"
        )
      )
    );

    return signed === ref.hash;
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

  const dbEnv = {
    ...process.env,
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
  };

  const cwd = path.join(repositoryRoot, "packages/db");

  execFileSync("bun", ["scripts/apply-pre-baseline.ts"], {
    cwd,
    env: dbEnv,
    stdio: "inherit",
  });

  execFileSync("bunx", ["prisma", "db", "migrate", "--db", url], {
    cwd,
    env: dbEnv,
    stdio: "inherit",
  });

  execFileSync("bun", ["scripts/apply-hand-sql.ts"], {
    cwd,
    env: dbEnv,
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
