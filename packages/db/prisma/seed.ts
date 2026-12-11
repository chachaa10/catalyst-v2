import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import {
  createPrismaClient,
  deriveDisplayName,
  pointsToLocalDatabase,
} from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

import { seedAcademics } from "./seed-parts/seed-academics";
import { seedGovernance } from "./seed-parts/seed-governance";
import { seedScenario } from "./seed-parts/seed-scenario";

class SeedFailed extends Data.TaggedError("SeedFailed")<{
  cause: unknown;
}> {}

const args = new Set(process.argv.slice(2));
const isProduction = args.has("--prod");
const isDevelopment = args.has("--dev");

if (isProduction && isDevelopment) {
  throw new Error("Choose one seed target: --dev or --prod");
}

const target = isProduction ? "production" : "development";
const connectionString = process.env["DATABASE_URL"];

if (connectionString === undefined || connectionString.length === 0) {
  throw new Error("DATABASE_URL is not set");
}

if (
  !pointsToLocalDatabase(connectionString) &&
  process.env["NEON_BRANCH"] !== target
) {
  process.stderr.write(
    `Refuse to seed ${target}: NEON_BRANCH is ${process.env["NEON_BRANCH"] ?? "missing"}.\n`
  );
  process.exit(1);
}

if (args.has("--check-target")) {
  process.stdout.write(`Seed target ${target} is valid.\n`);
  process.exit(0);
}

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

const SEED_PASSWORD = "SeedPass1234!";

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

  // 1. Governance/admin bootstrap: default Admin, v1.0 policy documents,
  //    disabled AI feature flags, and the canonical system_settings
  //    inventory (which now owns the upload-tier keys and the corrected
  //    200 MB per-user quota previously seeded inline here). In
  //    production the Admin credential is only created when the operator
  //    supplies SEED_ADMIN_PASSWORD_HASH (a scrypt hash in the same
  //    format as hashPassword above); in development the known seed
  //    password is hashed so the Admin can sign in locally. No production
  //    password is ever hardcoded.
  const envAdminPasswordHash = process.env["SEED_ADMIN_PASSWORD_HASH"];
  const adminPasswordHash =
    envAdminPasswordHash !== undefined && envAdminPasswordHash.length > 0
      ? envAdminPasswordHash
      : isProduction
        ? undefined
        : await hashPassword(SEED_PASSWORD);
  const admin = await seedGovernance(
    db,
    adminPasswordHash !== undefined ? { adminPasswordHash } : {}
  );
  log(
    `Admin: ${admin.slug} (${admin.email}, credential ${
      adminPasswordHash !== undefined ? "seeded" : "not seeded"
    })`
  );
  log("Policies: terms_and_conditions + data_privacy_notice v1.0 (current)");
  log("Feature flags: AI flags seeded disabled");
  log("System settings: canonical inventory upserted");

  // 2. Academics: the La Concepcion College institution, all 13 programs,
  //    the demo term, and one demo section per program at its OJT start
  //    year.
  const { institution, programs, term, sections } = await seedAcademics(db);
  log(`Institution: ${institution.slug} (${institution.name})`);
  log(`Programs: ${programs.length} upserted`);
  log(
    `Term: ${term.slug} (${term.academicYear} ${term.semester}); sections: ${sections.length} upserted`
  );

  // Core reference data not owned by any seed-parts module: the
  // credential-less system adviser (requirements author), the document
  // requirements, and the skill catalog the scenario links against.
  const systemAdviser = await db.user.upsert({
    where: { slug: SYSTEM_ADVISER.slug },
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

      return await db.requirement.upsert({
        where: { slug: requirement.slug },
        create: { slug: requirement.slug, ...data },
        update: data,
      });
    })
  );
  log(`Requirements: ${REQUIREMENTS.length} upserted`);

  await Promise.all(
    SEED_SKILLS.map(
      async ([slug, name]) =>
        await db.skill.upsert({
          where: { slug },
          create: { name, slug },
          update: { name },
        })
    )
  );
  log(`Skills: ${SEED_SKILLS.length} upserted`);

  // 3. Development demo scenario (replaces the former inline demo):
  //    scenario adviser/employer/students, verified company, posting,
  //    enrollments. Development/local only, as before — never in prod.
  if (!isProduction) {
    const scenario = await seedScenario(db);
    log(
      `Development scenario: adviser ${scenario.adviser.slug}, employer ${scenario.employer.slug}, students ${scenario.student.slug} + ${scenario.student2.slug}, company ${scenario.company.slug}, posting ${scenario.posting.slug}`
    );
  }

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  log(`Seed data is ready in ${seconds}s`);
};

const exit = await Effect.runPromiseExit(
  Effect.tryPromise({
    catch: (cause) => new SeedFailed({ cause }),
    try: async () => {
      await main();
    },
  }).pipe(
    Effect.ensuring(
      Effect.promise(async () => {
        await db.$disconnect();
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
