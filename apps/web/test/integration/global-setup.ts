import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";

import { Data, Effect } from "effect";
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
    psql(base, `DROP DATABASE "${name}" WITH (FORCE)`);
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
  const prefix = `${testDatabasePrefix}${randomUUID().replaceAll("-", "")}`;

  const template = `${prefix}_template`;

  const workerCount = vitest.config.maxWorkers ?? 1;

  const workers = Array.from(
    { length: workerCount },
    (...[, index]) => `${prefix}_w${index + 1}`
  );

  guardTestDatabase(urlForDatabase(base, template));

  createDatabase(base, template, created);

  migrate(base, template);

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
