import { createPrismaClient, pointsToLocalDatabase } from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

import type { Prisma } from "./generated/client";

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

const SYSTEM_ADVISER = {
  slug: "seed-adviser",
  email: "adviser@catalyst.seed",
  name: "Seed Adviser",
} as const;

interface ProgramSeed {
  slug: string;
  abbreviation: string;
  name: string;
  major: string | null;
  totalYearLevels: number;
  ojtStartYear: number;
  requiredHoursDefault: number;
}

const PROGRAMS: readonly ProgramSeed[] = [
  {
    slug: "bsa",
    abbreviation: "BSA",
    name: "Bachelor of Science in Accountancy",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsais",
    abbreviation: "BSAIS",
    name: "Bachelor of Science in Accounting Information System",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsat",
    abbreviation: "BSAT",
    name: "Bachelor of Science in Accounting Technology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsba",
    abbreviation: "BSBA",
    name: "Bachelor of Science in Business Administration",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsce",
    abbreviation: "BSCE",
    name: "Bachelor of Science in Civil Engineering",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 3,
    requiredHoursDefault: 300,
  },
  {
    slug: "bscrim",
    abbreviation: "BSCRIM",
    name: "Bachelor of Science in Criminology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bael",
    abbreviation: "BAEL",
    name: "Bachelor of Arts in English Language",
    major: "Mass Communication",
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bshm",
    abbreviation: "BSHM",
    name: "Bachelor of Science in Hospitality Management",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsis",
    abbreviation: "BSIS",
    name: "Bachelor of Science in Information Systems",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 486,
  },
  {
    slug: "bspsych",
    abbreviation: "BSPSYCH",
    name: "Bachelor of Science in Psychology",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "beed",
    abbreviation: "BEEd",
    name: "Bachelor of Elementary Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bsed",
    abbreviation: "BSEd",
    name: "Bachelor of Secondary Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
  {
    slug: "bped",
    abbreviation: "BPEd",
    name: "Bachelor of Physical Education",
    major: null,
    totalYearLevels: 4,
    ojtStartYear: 4,
    requiredHoursDefault: 300,
  },
];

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

const SYSTEM_SETTINGS: readonly (readonly [string, Prisma.InputJsonValue])[] = [
  ["auth.rate_limit.max_requests", 100],
  ["auth.rate_limit.window_seconds", 60],
  ["auth.signin_max_requests", 30],
  ["auth.signin_window_seconds", 60],
  ["email.enabled", true],
  ["email.resend_cooldown_seconds", 60],
  ["email.resend_max_per_hour", 5],
  ["files.max_size_bytes.compilation", 26_214_400],
  ["files.max_size_bytes.document", 10_485_760],
  ["files.max_size_bytes.image", 2_097_152],
  ["files.max_size_bytes.resume", 5_242_880],
  ["hours.daily_limit", 480],
  ["notification.retention_days", 90],
  ["pagination.default_page_size", 20],
  ["pagination.max_page_size", 100],
  ["provider.timeout_seconds", 10],
  ["uploads.enabled", true],
  ["uploads.per_user_quota_bytes", 104_857_600],
  ["worker.backoff_base_seconds", 30],
  ["worker.batch_size", 50],
  ["worker.max_attempts", 5],
];

const main = async () => {
  const startedAt = performance.now();
  log(`Seeding ${target} database (reference data, idempotent)`);

  const institution = await db.institution.upsert({
    where: { slug: "main" },
    create: { slug: "main", name: "Catalyst Main Institution" },
    update: { name: "Catalyst Main Institution" },
  });

  log(`Institution: ${institution.slug} (${institution.name})`);

  const systemAdviser = await db.user.upsert({
    where: { slug: SYSTEM_ADVISER.slug },
    create: {
      slug: SYSTEM_ADVISER.slug,
      email: SYSTEM_ADVISER.email,
      name: SYSTEM_ADVISER.name,
      givenName: "Seed",
      surname: "Adviser",
      role: "adviser",
      status: "active",
    },
    update: {
      email: SYSTEM_ADVISER.email,
      name: SYSTEM_ADVISER.name,
      givenName: "Seed",
      surname: "Adviser",
      role: "adviser",
      status: "active",
    },
  });

  log(`System adviser (no credential): ${systemAdviser.slug}`);

  await Promise.all(
    PROGRAMS.map(async (program) => {
      const data = {
        abbreviation: program.abbreviation,
        institutionId: institution.id,
        major: program.major,
        name: program.name,
        ojtStartYear: program.ojtStartYear,
        requiredHoursDefault: program.requiredHoursDefault,
        status: "active" as const,
        totalYearLevels: program.totalYearLevels,
      };

      return await db.program.upsert({
        where: { slug: program.slug },
        create: { slug: program.slug, ...data },
        update: data,
      });
    })
  );
  log(`Programs: ${PROGRAMS.length} upserted`);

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
    SYSTEM_SETTINGS.map(
      async ([settingKey, settingValue]) =>
        await db.systemSetting.upsert({
          where: { settingKey },
          create: { settingKey, settingValue },
          update: { settingValue },
        })
    )
  );
  log(`System settings: ${SYSTEM_SETTINGS.length} upserted`);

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
