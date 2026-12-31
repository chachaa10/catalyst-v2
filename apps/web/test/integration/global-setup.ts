import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { Data, Effect, Schema } from "effect";
import type { Vitest } from "vite-plus/test/node";

import {
  databaseUrl,
  guardTestDatabase,
  repositoryRoot,
  testDatabasePrefix,
  urlForDatabase,
} from "./env";

class DatabaseSetupFailure extends Data.TaggedError("DatabaseSetupFailure")<{
  readonly message: string;
}> {}

const psql = (base: string, statement: string) => {
  execFileSync("psql", [base, "-v", "ON_ERROR_STOP=1", "-c", statement], {
    stdio: "pipe",
  });
};

const query = (
  base: string,
  statement: string,
  variables: Record<string, string> = {}
) => {
  const args = [base, "-v", "ON_ERROR_STOP=1", "-t", "-A"];

  for (const [name, value] of Object.entries(variables)) {
    args.push("-v", `${name}=${value}`);
  }

  return execFileSync("psql", args, {
    encoding: "utf-8",
    input: `${statement}\n`,
  }).trim();
};

const checkoutKey = createHash("sha1")
  .update(repositoryRoot)
  .digest("hex")
  .slice(0, 8);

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

const templateName = () =>
  `${testDatabasePrefix}tpl_${checkoutKey}_${migrationsHash()}`;

const databaseExists = (base: string, name: string) =>
  query(base, "SELECT 1 FROM pg_database WHERE datname = :'target'", {
    target: name,
  }) === "1";

const templateIsMigrated = (base: string, name: string) => {
  try {
    const signed = query(
      urlForDatabase(base, name),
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
  const names = query(
    base,
    "SELECT datname FROM pg_database WHERE starts_with(datname, :'prefix')",
    { prefix: `${testDatabasePrefix}tpl_${checkoutKey}_` }
  )
    .split("\n")
    .filter((name) => name !== "" && name !== keep);

  for (const name of names) {
    dropDatabase(base, name);
  }
};

const createDatabase = (
  base: string,
  name: string,
  created: string[],
  from?: string
) => {
  psql(
    base,
    `CREATE DATABASE "${name}"${from === undefined ? "" : ` TEMPLATE "${from}"`}`
  );
  created.push(name);
};

const dropDatabases = (base: string, created: string[]) => {
  for (const name of created.toReversed()) {
    dropDatabase(base, name);
  }
};

const migrate = (base: string, template: string) => {
  const templateUrl = urlForDatabase(base, template);

  const dbEnv = {
    ...process.env,
    DATABASE_URL: templateUrl,
    DATABASE_URL_UNPOOLED: templateUrl,
  };

  execFileSync("bun", ["scripts/apply-pre-baseline.ts"], {
    cwd: path.join(repositoryRoot, "packages/db"),
    env: dbEnv,
    stdio: "inherit",
  });

  execFileSync("bunx", ["prisma", "db", "migrate"], {
    cwd: path.join(repositoryRoot, "packages/db"),
    env: dbEnv,
    stdio: "inherit",
  });

  execFileSync("bun", ["scripts/apply-hand-sql.ts"], {
    cwd: path.join(repositoryRoot, "packages/db"),
    env: dbEnv,
    stdio: "inherit",
  });
};

const prepare = (vitest: Vitest, base: string, created: string[]) => {
  const template = templateName();

  guardTestDatabase(urlForDatabase(base, template));

  if (!databaseExists(base, template) || !templateIsMigrated(base, template)) {
    dropDatabase(base, template);
    psql(base, `CREATE DATABASE "${template}"`);
    migrate(base, template);
  }

  dropStaleTemplates(base, template);

  const prefix = `${testDatabasePrefix}${randomUUID().replaceAll("-", "")}`;

  const workerCount = vitest.config.maxWorkers ?? 1;

  const workers = Array.from(
    { length: workerCount },
    (...[, index]) => `${prefix}_w${index + 1}`
  );

  for (const name of workers) {
    createDatabase(base, name, created, template);
  }

  vitest.provide(
    "testDatabaseUrls",
    workers.map((name) => urlForDatabase(base, name))
  );
};

export default async function setup(vitest: Vitest) {
  const base = databaseUrl();

  const created: string[] = [];

  const program = Effect.try({
    catch: (cause) =>
      new DatabaseSetupFailure({
        message: cause instanceof Error ? cause.message : String(cause),
      }),
    try: () => {
      prepare(vitest, base, created);
    },
  }).pipe(
    Effect.matchEffect({
      onFailure: (failure) =>
        Effect.andThen(
          Effect.sync(() => {
            dropDatabases(base, created);
          }),
          () => Effect.fail(failure)
        ),
      onSuccess: () => Effect.void,
    })
  );

  await Effect.runPromise(program);

  return () => {
    dropDatabases(base, created);
  };
}
