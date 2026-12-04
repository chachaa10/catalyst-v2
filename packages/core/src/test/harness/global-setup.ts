import { execFileSync } from "node:child_process";
import path from "node:path";

import { Data, Effect } from "effect";

import {
  databaseUrl,
  repositoryRoot,
  testDatabaseName,
  testDatabaseUrl,
} from "./env";

class DatabaseSetupFailure extends Data.TaggedError("DatabaseSetupFailure")<{
  readonly message: string;
}> {}

export default async function setup() {
  const url = testDatabaseUrl();
  const base = databaseUrl();

  const createDatabase = Effect.try({
    catch: (cause) =>
      new DatabaseSetupFailure({
        message: cause instanceof Error ? cause.message : String(cause),
      }),
    try: () =>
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
      ),
  }).pipe(Effect.asVoid);

  const migrate = Effect.try({
    catch: (cause) =>
      new DatabaseSetupFailure({
        message: cause instanceof Error ? cause.message : String(cause),
      }),
    try: () =>
      execFileSync("bunx", ["prisma", "migrate", "deploy"], {
        cwd: path.resolve(repositoryRoot, "packages/db"),
        env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
        stdio: "pipe",
      }),
  });

  await Effect.runPromise(
    Effect.gen(function* setupEffect() {
      yield* createDatabase.pipe(
        Effect.catchIf(
          (error) => error.message.includes("already exists"),
          () => Effect.void
        )
      );
      yield* migrate;
    })
  );
}
