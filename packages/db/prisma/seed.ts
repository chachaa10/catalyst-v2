import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import {
  createPrismaClient,
  deriveDisplayName,
  pointsToLocalDatabase,
} from "@db/index";
import { Cause, Data, Effect, Exit, ManagedRuntime } from "effect";

import { createAppLayer } from "../../core/src/layers";
import { deployAdmin } from "../../core/src/modules/identity/identity.public";
import { seedAcademics } from "./seed-parts/seed-academics";
import { seedGovernance } from "./seed-parts/seed-governance";
import {
  seedScenario,
  syncScenarioRequirementSubmissions,
} from "./seed-parts/seed-scenario";
import {
  failOnPartialDemo,
  isDemoComplete,
  isLocalVolumeDatabase,
  readSeedState,
  seedVolume,
} from "./seed-parts/seed-volume";

class SeedFailed extends Data.TaggedError("SeedFailed")<{
  cause: unknown;
}> {}

const seedFailed = (cause: unknown) =>
  cause instanceof SeedFailed ? cause : new SeedFailed({ cause });

const readEnv = (name: string) => process.env[name];

const args = new Set(process.argv.slice(2));
const isProduction = args.has("--prod");
const isDevelopment = args.has("--dev");

if (isProduction && isDevelopment) {
  throw new Error("Choose one seed target: --dev or --prod");
}

const target = isProduction ? "production" : "development";
const connectionString = readEnv("DATABASE_URL");

if (connectionString === undefined || connectionString.length === 0) {
  throw new Error("DATABASE_URL is not set");
}

if (
  !pointsToLocalDatabase(connectionString) &&
  readEnv("NEON_BRANCH") !== target
) {
  process.stderr.write(
    `Refuse to seed ${target}: NEON_BRANCH is ${readEnv("NEON_BRANCH") ?? "missing"}.\n`
  );
  process.exit(1);
}

if (args.has("--check-target")) {
  process.stdout.write(`Seed target ${target} is valid.\n`);
  process.exit(0);
}

const volumeTarget =
  isDevelopment &&
  !isProduction &&
  !args.has("--check-target") &&
  isLocalVolumeDatabase(connectionString);

const db = createPrismaClient({ DATABASE_URL: connectionString });

const log = (message: string) => process.stdout.write(`${message}\n`);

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

const SEED_PASSWORD = "Qwert1234";

const SYSTEM_ADVISER = {
  slug: "seed-adviser",
  email: "adviser@catalyst.seed",
} as const;

interface RequirementSeed {
  slug: string;
  name: string;
  stage: "pre_deployment" | "during" | "completion";
  frequency: "once" | "daily" | "weekly";
  isRequired: boolean;
  instructions: string;
}

const REQUIREMENTS: readonly RequirementSeed[] = [
  {
    slug: "resume",
    name: "Resume",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions: "Student resume (PDF or DOCX).",
  },
  {
    slug: "moa",
    name: "Memorandum of Agreement (MOA)",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions: "Signed MOA between the school and the host company.",
  },
  {
    slug: "scr",
    name: "Statement of Co-Responsibility (SCR)",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions: "Signed statement of co-responsibility.",
  },
  {
    slug: "endorsement-letter",
    name: "Endorsement Letter",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions: "School endorsement letter for the deployment.",
  },
  {
    slug: "company-acceptance-form",
    name: "Company Acceptance Form",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions: "Company proof of acceptance of the student.",
  },
  {
    slug: "valid-ids",
    name: "Valid IDs (student and parent or guardian)",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions:
      "Photocopy one valid ID for the student and one for a parent or guardian together on one sheet of short bond paper.",
  },
  {
    slug: "com",
    name: "Certificate of Matriculation (COM)",
    stage: "pre_deployment",
    frequency: "once",
    isRequired: true,
    instructions:
      "Photocopy the fourth-year first-semester Certificate of Matriculation on short bond paper.",
  },
  {
    slug: "ledger",
    name: "Ledger",
    stage: "during",
    frequency: "daily",
    isRequired: true,
    instructions: "Ledger supporting rendered hours.",
  },
  {
    slug: "weekly-accomplishment-report",
    name: "Weekly Accomplishment Report",
    stage: "during",
    frequency: "weekly",
    isRequired: true,
    instructions: "Compiled weekly report PDF.",
  },
  {
    slug: "certificate-of-completion",
    name: "Certificate of Completion",
    stage: "completion",
    frequency: "once",
    isRequired: true,
    instructions: "Certificate issued after completion.",
  },
  {
    slug: "performance-evaluation-form",
    name: "Performance Evaluation Form",
    stage: "completion",
    frequency: "once",
    isRequired: true,
    instructions: "Company performance evaluation of the student.",
  },
  {
    slug: "narrative-report",
    name: "Narrative Report",
    stage: "completion",
    frequency: "once",
    isRequired: false,
    instructions:
      "Narrative report PDF (required only if the program requires it).",
  },
];

const SEED_SKILLS: readonly (readonly [string, string])[] = [
  ["data-analysis", "Data analysis"],
  ["reporting", "Reporting"],
  ["documentation", "Documentation"],
  ["presentation", "Presentation"],
  ["records-management", "Records management"],
  ["scheduling", "Scheduling"],
  ["database-basics", "Database basics"],
  ["spreadsheet-tools", "Spreadsheet tools"],
  ["technical-support", "Technical support"],
  ["process-improvement", "Process improvement"],
  ["quality-checks", "Quality checks"],
  ["team-coordination", "Team coordination"],
];

const main = async () => {
  const startedAt = performance.now();
  log(`Seeding ${target} database (reference data, idempotent)`);

  const configuredHash = readEnv("SEED_ADMIN_PASSWORD_HASH");

  if (isProduction) {
    const deploy = async () => {
      const runtime = ManagedRuntime.make(createAppLayer(db));

      try {
        return await runtime.runPromise(
          deployAdmin({
            authorization: args.has("--handover")
              ? (readEnv("ADMIN_HANDOVER_AUTHORIZATION") ?? "")
              : undefined,
            email: readEnv("SEED_ADMIN_EMAIL"),
            givenName: readEnv("SEED_ADMIN_GIVEN_NAME"),
            passwordHash: configuredHash,
            replaces: args.has("--handover")
              ? (readEnv("ADMIN_HANDOVER_FROM") ?? "")
              : undefined,
            surname: readEnv("SEED_ADMIN_SURNAME"),
          })
        );
      } finally {
        await runtime.dispose();
      }
    };

    const deployedAdmin = await deploy();

    log(`Current Admin ID: ${deployedAdmin.slug}`);

    if (args.has("--handover")) {
      return;
    }

    await seedGovernance(db, { deployedAdmin });
  } else {
    const adminPasswordHash =
      configuredHash ?? (await hashPassword(SEED_PASSWORD));

    await seedGovernance(db, { adminPasswordHash });
    log("Development Admin and policies seeded.");
  }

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

  await Promise.all(
    REQUIREMENTS.map(async (requirement) => {
      const data = {
        allowedFileFormats: "pdf,docx",
        createdById: systemAdviser.id,
        frequency: requirement.frequency,
        instructions: requirement.instructions,
        isCurrent: true,
        isRequired: requirement.isRequired,
        name: requirement.name,
        stage: requirement.stage,
        status: "active" as const,
        versionNo: 1,
      };

      return await db.orm.public.Requirement.upsert({
        create: { slug: requirement.slug, ...data },
        update: data,
        conflictOn: ["slug"],
      });
    })
  );
  log(`Requirements: ${REQUIREMENTS.length} upserted`);

  await Promise.all(
    SEED_SKILLS.map(
      async ([slug, name]) =>
        await db.orm.public.Skill.upsert({
          create: { name, slug },
          update: { name },
          conflictOn: ["slug"],
        })
    )
  );
  log(`Skills: ${SEED_SKILLS.length} upserted`);

  if (!isProduction) {
    const scenario = await seedScenario(db);
    log(
      `Development scenario: adviser ${scenario.adviser.slug}, auditor ${scenario.auditor.slug}, employer ${scenario.employer.slug}, students ${scenario.student.slug} to ${scenario.student6.slug}, company ${scenario.company.slug}, posting ${scenario.posting.slug}`
    );
  }

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  log(`Seed data is ready in ${seconds}s`);
};

const seedBase = Effect.tryPromise({
  catch: seedFailed,
  try: async () => {
    await main();
  },
});

const syncScenarioDocuments = Effect.tryPromise({
  catch: seedFailed,
  try: async () => {
    await syncScenarioRequirementSubmissions(db);
  },
});

const program = Effect.gen(function* seedProgram() {
  if (!volumeTarget) {
    yield* seedBase;

    if (!isProduction) {
      yield* syncScenarioDocuments;
    }

    return;
  }

  const state = yield* readSeedState(db, seedFailed);

  yield* failOnPartialDemo(state.demo, seedFailed);

  if (!state.baseComplete) {
    log("Applying the base seed before the demo volume.");
  }

  yield* seedBase;

  if (isDemoComplete(state.demo)) {
    log(
      "Demo volume already present (500 students, 200 placements). Reusing it."
    );
  } else {
    const outcome = yield* seedVolume(db, seedFailed);

    log(
      outcome === "skipped"
        ? "Demo volume already present. Skipped."
        : "Demo volume seeded: 500 students, 200 placements."
    );
  }

  yield* syncScenarioDocuments;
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
