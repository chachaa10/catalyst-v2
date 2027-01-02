import { createPrismaClient, pointsToLocalDatabase } from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

import { promptSeedCredentials } from "./seed-parts/seed-credentials";
import { runDevelopmentSeed } from "./seed-parts/seed-development";
import { isLocalVolumeDatabase } from "./seed-parts/seed-volume";

class SeedFailed extends Data.TaggedError("SeedFailed")<{
  cause: unknown;
}> {}

const seedFailed = (cause: unknown) =>
  cause instanceof SeedFailed ? cause : new SeedFailed({ cause });

const readEnv = (name: string) => process.env[name];

const args = new Set(process.argv.slice(2));

if (args.has("--prod")) {
  await import("./seed-prod");
  process.exit(process.exitCode ?? 0);
}

const connectionString = readEnv("DATABASE_URL");

if (connectionString === undefined || connectionString.length === 0) {
  throw new Error("DATABASE_URL is not set");
}

if (
  !pointsToLocalDatabase(connectionString) &&
  readEnv("NEON_BRANCH") !== "development"
) {
  process.stderr.write(
    `Refuse to seed development: NEON_BRANCH is ${readEnv("NEON_BRANCH") ?? "missing"}.\n`
  );
  process.exit(1);
}

if (args.has("--check-target")) {
  process.stdout.write("Seed target development is valid.\n");
  process.exit(0);
}

const size = args.has("--minimum") ? "minimum" : "many";
const volumeTarget = isLocalVolumeDatabase(connectionString);
const credentials = await promptSeedCredentials();
const db = createPrismaClient({ DATABASE_URL: connectionString });

const log = (message: string) => {
  process.stdout.write(`${message}\n`);
};

const program = runDevelopmentSeed({
  credentials,
  db,
  fail: seedFailed,
  log,
  size,
  volumeTarget,
});

const exit = await Effect.runPromiseExit(
  program.pipe(
    Effect.ensuring(
      Effect.promise(async () => {
        await db.close();
      })
    )
  )
);

if (Exit.isFailure(exit)) {
  const failure = Cause.squash(exit.cause);
  let message = Cause.pretty(exit.cause);

  if (failure instanceof SeedFailed) {
    message =
      failure.cause instanceof Error
        ? failure.cause.message
        : String(failure.cause);
  }

  process.stderr.write(`Seed failed: ${message}\n`);
  process.exitCode = 1;
}
