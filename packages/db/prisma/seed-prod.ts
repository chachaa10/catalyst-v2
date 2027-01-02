import { createPrismaClient, pointsToLocalDatabase } from "@db/index";
import {
  Cause,
  Data,
  Effect,
  Exit,
  ManagedRuntime,
  Option,
  Schema,
} from "effect";

import { createAppLayer } from "../../core/src/layers";
import {
  deployAdmin,
  deploymentRequestSchema,
} from "../../core/src/modules/identity/identity.public";
import { seedInstitutionAndPrograms } from "./seed-parts/seed-academics";
import { promptSeedCredentials } from "./seed-parts/seed-credentials";
import type { SeedCredentials } from "./seed-parts/seed-credentials";
import { runDevelopmentSeed } from "./seed-parts/seed-development";
import { seedGovernance } from "./seed-parts/seed-governance";
import { logMinimumSeedData } from "./seed-parts/seed-log";
import { hashSeedPassword } from "./seed-parts/seed-password";
import {
  seedRequirements,
  seedSkillAliases,
  seedSkills,
} from "./seed-parts/seed-reference";
import { resetSeedData } from "./seed-parts/seed-reset";

class SeedFailed extends Data.TaggedError("SeedFailed")<{
  cause: unknown;
}> {}

const seedFailed = (cause: unknown) =>
  cause instanceof SeedFailed ? cause : new SeedFailed({ cause });

const readEnv = (name: string) => process.env[name];

const args = new Set(process.argv.slice(2));
const isHandover = args.has("--handover");
const size = args.has("--many") ? "many" : "minimum";
const connectionString = readEnv("DATABASE_URL");

if (connectionString === undefined || connectionString.length === 0) {
  throw new Error("DATABASE_URL is not set");
}

if (
  !pointsToLocalDatabase(connectionString) &&
  readEnv("NEON_BRANCH") !== "production"
) {
  process.stderr.write(
    `Refuse to seed production: NEON_BRANCH is ${readEnv("NEON_BRANCH") ?? "missing"}.\n`
  );
  process.exit(1);
}

if (args.has("--check-target")) {
  process.stdout.write("Seed target production is valid.\n");
  process.exit(0);
}

const db = createPrismaClient({ DATABASE_URL: connectionString });

const log = (message: string) => {
  process.stdout.write(`${message}\n`);
};

const productionAdminInput = async (credentials: SeedCredentials) => ({
  authorization: isHandover
    ? (readEnv("ADMIN_HANDOVER_AUTHORIZATION") ?? "")
    : undefined,
  email: credentials.adminEmail,
  givenName: (readEnv("SEED_ADMIN_GIVEN_NAME") ?? "Seed").trim() || "Seed",
  passwordHash: await hashSeedPassword(credentials.adminPassword),
  replaces: isHandover ? (readEnv("ADMIN_HANDOVER_FROM") ?? "") : undefined,
  surname: (readEnv("SEED_ADMIN_SURNAME") ?? "Admin").trim() || "Admin",
});

const validateAdminInput = (
  adminInput: Awaited<ReturnType<typeof productionAdminInput>>
) => {
  const decoded = Schema.decodeOption(deploymentRequestSchema)(adminInput);

  if (Option.isNone(decoded)) {
    throw new Error("Invalid Admin deployment credentials.");
  }
};

const runDevelopmentSeedOrThrow = async (input: {
  readonly credentials: SeedCredentials;
  readonly size: "minimum" | "many";
  readonly volumeTarget: boolean;
}) => {
  const exit = await Effect.runPromiseExit(
    runDevelopmentSeed({
      credentials: input.credentials,
      db,
      fail: seedFailed,
      log,
      size: input.size,
      volumeTarget: input.volumeTarget,
    })
  );

  if (Exit.isFailure(exit)) {
    const failure = Cause.squash(exit.cause);

    if (failure instanceof SeedFailed) {
      throw failure;
    }

    throw new Error(
      failure instanceof Error ? failure.message : String(failure)
    );
  }
};

const deployProductionAdmin = async (
  adminInput: Awaited<ReturnType<typeof productionAdminInput>>
) => {
  const runtime = ManagedRuntime.make(createAppLayer(db));

  try {
    return await runtime.runPromise(deployAdmin(adminInput));
  } finally {
    await runtime.dispose();
  }
};

const seedMinimumProduction = async (
  startedAt: number,
  credentials: SeedCredentials
) => {
  const adminInput = await productionAdminInput(credentials);

  validateAdminInput(adminInput);

  if (!isHandover) {
    await resetSeedData(db);
    log("Existing seed data cleared.");
  }

  log("Seeding production database with minimum reference data (idempotent)");

  const admin = await deployProductionAdmin(adminInput);

  log(`Current Admin ID: ${admin.slug}`);

  if (isHandover) {
    return;
  }

  const { institution, programs } = await seedInstitutionAndPrograms(db);

  await db.orm.public.User.where({ id: admin.id }).updateFirst({
    institutionId: institution.id,
  });

  log(`Institution: ${institution.slug} (${institution.name})`);
  log(`Programs: ${programs.length} upserted`);
  log(`Admin linked to institution: ${institution.slug}`);

  await seedGovernance(db, { deployedAdmin: admin });
  log("Feature flags: AI flags seeded disabled");
  log("System settings: canonical inventory upserted");

  const requirements = await seedRequirements(db, admin.id);
  log(`Requirements: ${requirements.length} upserted`);

  const skills = await seedSkills(db);
  log(`Skills: ${skills} upserted`);

  const aliases = await seedSkillAliases(db);
  log(`Skill search aliases: ${aliases.length} upserted`);

  await logMinimumSeedData(db, log, aliases);

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  log(`Minimum production data is ready in ${seconds}s`);
};

const main = async () => {
  const startedAt = performance.now();
  const credentials = await promptSeedCredentials();

  if (size === "many") {
    log("Seeding production database with synthetic data (idempotent)");
    await runDevelopmentSeedOrThrow({
      credentials,
      size: "many",
      volumeTarget: true,
    });

    return;
  }

  await seedMinimumProduction(startedAt, credentials);
};

const program = Effect.tryPromise({
  catch: seedFailed,
  try: async () => {
    await main();
  },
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
