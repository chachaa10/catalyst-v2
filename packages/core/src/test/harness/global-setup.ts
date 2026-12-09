import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";

import { Data, Effect } from "effect";
import type { Vitest } from "vitest/node";

import { databaseUrl, repositoryRoot } from "./env";

class DatabaseSetupFailure extends Data.TaggedError("DatabaseSetupFailure")<{
  readonly message: string;
}> {}

const run = (
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd?: string
) =>
  Effect.try({
    catch: (cause) =>
      new DatabaseSetupFailure({
        message: cause instanceof Error ? cause.message : String(cause),
      }),
    try: () =>
      execFileSync(command, args, {
        cwd,
        env: { ...process.env, ...env },
        stdio: "pipe",
      }),
  }).pipe(Effect.asVoid);

const psql = (base: string, sql: string) => {
  const url = new URL(base);

  const password =
    url.searchParams.get("password") ?? decodeURIComponent(url.password);

  url.password = "";
  url.searchParams.delete("password");

  return run(
    "psql",
    ["-X", "-d", url.toString(), "-v", "ON_ERROR_STOP=1", "-c", sql],
    password === "" ? {} : { PGPASSWORD: password }
  );
};

const urlForDatabase = (base: string, name: string) => {
  const url = new URL(base);
  url.pathname = `/${name}`;

  return url.toString();
};

export default async function setup(vitest: Vitest) {
  const base = databaseUrl();

  const prefix = `catalyst_test_${randomUUID().replaceAll("-", "")}`;

  const template = `${prefix}_template`;

  const workers = Array.from(
    { length: vitest.config.maxWorkers },
    (...[, index]) => `${prefix}_w${index + 1}`
  );

  const created: string[] = [];

  const create = (name: string, from?: string) =>
    psql(
      base,
      `CREATE DATABASE "${name}"${from === undefined ? "" : ` TEMPLATE "${from}"`}`
    ).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          created.push(name);
        })
      )
    );

  const cleanup = () =>
    Effect.forEach(
      created.toReversed(),
      (name) => psql(base, `DROP DATABASE "${name}" WITH (FORCE)`),
      { discard: true }
    );

  const prepared = Effect.gen(function* prepare() {
    yield* create(template);

    const url = urlForDatabase(base, template);

    yield* run(
      "bunx",
      ["prisma", "migrate", "deploy"],
      { DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
      path.resolve(repositoryRoot, "packages/db")
    );

    yield* Effect.forEach(workers, (name) => create(name, template), {
      discard: true,
    });

    vitest.provide(
      "testDatabaseUrls",
      workers.map((name) => urlForDatabase(base, name))
    );
  });

  await Effect.runPromise(
    Effect.matchEffect(prepared, {
      onFailure: (failure) =>
        Effect.andThen(cleanup(), () => Effect.fail(failure)),
      onSuccess: () => Effect.void,
    })
  );

  return async () => {
    await Effect.runPromise(cleanup());
  };
}
