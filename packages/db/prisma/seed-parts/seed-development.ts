import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import { deriveDisplayName } from "@db/index";
import type { Database } from "@db/index";
import { Effect } from "effect";

import { seedAcademics, seedInstitutionAndPrograms } from "./seed-academics";
import { seedGovernance } from "./seed-governance";
import { logMinimumSeedData } from "./seed-log";
import {
  seedRequirements,
  seedSkillAliases,
  seedSkills,
} from "./seed-reference";
import { resetSeedData } from "./seed-reset";
import {
  seedScenario,
  syncScenarioRequirementSubmissions,
} from "./seed-scenario";
import {
  failOnPartialDemo,
  isDemoComplete,
  readSeedState,
  seedVolume,
} from "./seed-volume";

export type SeedSize = "minimum" | "many";

type Fail<E> = (cause: unknown) => E;

const SEED_PASSWORD = "Qwert1234";

const SYSTEM_ADVISER = {
  slug: "seed-adviser",
  email: "adviser@catalyst.seed",
} as const;

const scryptAsync = promisify<string, string, number, ScryptOptions, Buffer>(
  scrypt
);

const hashPassword = async (password: string) => {
  const salt = randomBytes(16).toString("hex");

  const derived = await scryptAsync(password.normalize("NFKC"), salt, 64, {
    N: 16_384,
    maxmem: 128 * 16_384 * 16 * 2,
    p: 1,
    r: 16,
  });

  return `${salt}:${derived.toString("hex")}`;
};

const seedMinimum = async (db: Database, log: (message: string) => void) => {
  const startedAt = performance.now();
  log("Seeding minimum development data (reference data, idempotent)");

  const configuredHash = process.env["SEED_ADMIN_PASSWORD_HASH"];

  const adminPasswordHash =
    configuredHash ?? (await hashPassword(SEED_PASSWORD));

  await seedGovernance(db, { adminPasswordHash, skipPolicies: true });
  log("Development Admin seeded.");
  log("Feature flags: AI flags seeded disabled");
  log("System settings: canonical inventory upserted");

  const { institution, programs } = await seedInstitutionAndPrograms(db);

  const admin = await db.orm.public.User.where({ role: "admin" })
    .orderBy((user) => user.id.asc())
    .first();

  if (admin === null) {
    throw new Error("Development Admin missing after governance seed.");
  }

  await db.orm.public.User.where({ id: admin.id }).updateFirst({
    institutionId: institution.id,
  });

  log(`Institution: ${institution.slug} (${institution.name})`);
  log(`Programs: ${programs.length} upserted`);
  log(`Admin linked to institution: ${institution.slug}`);

  const requirements = await seedRequirements(db, admin.id);
  log(`Requirements: ${requirements.length} upserted`);

  const skills = await seedSkills(db);
  log(`Skills: ${skills} upserted`);

  const aliases = await seedSkillAliases(db);
  log(`Skill search aliases: ${aliases.length} upserted`);

  await logMinimumSeedData(db, log, aliases);

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  log(`Minimum development data is ready in ${seconds}s`);
};

const seedManyBase = async (db: Database, log: (message: string) => void) => {
  const startedAt = performance.now();
  log("Seeding development database (reference data, idempotent)");

  const configuredHash = process.env["SEED_ADMIN_PASSWORD_HASH"];

  const adminPasswordHash =
    configuredHash ?? (await hashPassword(SEED_PASSWORD));

  await seedGovernance(db, { adminPasswordHash });
  log("Development Admin and policies seeded.");

  log("Feature flags: AI flags seeded disabled");
  log("System settings: canonical inventory upserted");

  const { institution, programs, term, sections } = await seedAcademics(db);
  log(`Institution: ${institution.slug} (${institution.name})`);
  log(`Programs: ${programs.length} upserted`);
  log(
    `Term: ${term.slug} (${term.academicYear} ${term.semester}); sections: ${sections.length} upserted`
  );

  const systemAdviser = await db.orm.public.User.upsert({
    create: {
      slug: SYSTEM_ADVISER.slug,
      email: SYSTEM_ADVISER.email,
      name: deriveDisplayName({ givenName: "Seed", surname: "Adviser" }),
      givenName: "Seed",
      surname: "Adviser",
      role: "adviser",
      status: "active",
    },
    update: {
      email: SYSTEM_ADVISER.email,
      name: deriveDisplayName({ givenName: "Seed", surname: "Adviser" }),
      givenName: "Seed",
      surname: "Adviser",
      role: "adviser",
      status: "active",
    },
    conflictOn: ["slug"],
  });

  log(`System adviser (no credential): ${systemAdviser.slug}`);

  const requirements = await seedRequirements(db, systemAdviser.id);
  log(`Requirements: ${requirements.length} upserted`);

  const skills = await seedSkills(db);
  log(`Skills: ${skills} upserted`);

  const aliases = await seedSkillAliases(db);
  log(`Skill search aliases: ${aliases.length} upserted`);

  const scenario = await seedScenario(db, log);
  log(
    `Development scenario: adviser ${scenario.adviser.slug}, auditor ${scenario.auditor.slug}, employer ${scenario.employer.slug}, students ${scenario.student.slug} to ${scenario.student6.slug}, company ${scenario.company.slug}, posting ${scenario.posting.slug}`
  );

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  log(`Development seed data is ready in ${seconds}s`);
};

export const runDevelopmentSeed = <E>(options: {
  db: Database;
  fail: Fail<E>;
  log: (message: string) => void;
  size: SeedSize;
  volumeTarget: boolean;
}) =>
  Effect.gen(function* seedDevelopment() {
    const { db, fail, log, size, volumeTarget } = options;

    yield* Effect.tryPromise({
      catch: fail,
      try: async () => {
        await resetSeedData(db);
      },
    });
    log("Existing seed data cleared.");

    if (size === "minimum") {
      yield* Effect.tryPromise({
        catch: fail,
        try: async () => {
          await seedMinimum(db, log);
        },
      });

      return;
    }

    const seedBase = Effect.tryPromise({
      catch: fail,
      try: async () => {
        await seedManyBase(db, log);
      },
    });

    const syncScenarioDocuments = Effect.tryPromise({
      catch: fail,
      try: async () => {
        await syncScenarioRequirementSubmissions(db);
      },
    });

    if (!volumeTarget) {
      yield* seedBase;
      yield* syncScenarioDocuments;

      return;
    }

    const state = yield* readSeedState(db, fail);

    yield* failOnPartialDemo(state.demo, fail);

    if (!state.baseComplete) {
      log("Applying the base seed before the demo volume.");
    }

    yield* seedBase;

    if (isDemoComplete(state.demo)) {
      log(
        "Demo volume already present (500 students, 200 placements). Reusing it."
      );
    } else {
      log("Demo volume: starting.");

      const outcome = yield* seedVolume(db, fail, log);

      log(
        outcome === "skipped"
          ? "Demo volume already present. Skipped."
          : "Demo volume seeded: 500 students, 200 placements."
      );
    }

    yield* syncScenarioDocuments;
  });
