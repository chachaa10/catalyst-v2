import { randomBytes, scrypt } from "node:crypto";
import type { ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

import {
  createPrismaClient,
  deriveDisplayName,
  pointsToLocalDatabase,
} from "@db/index";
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
const SEED_TERM_START = new Date("2026-06-01T00:00:00.000Z");
const SEED_TERM_END = new Date("2026-11-30T00:00:00.000Z");
const SEED_DEADLINE = new Date("2027-01-31T00:00:00.000Z");
const SEED_DUE_DATE = new Date("2027-01-15T00:00:00.000Z");
const SEED_EXPIRED_AT = new Date("2026-01-01T00:00:00.000Z");

const SYSTEM_ADVISER = {
  slug: "seed-adviser",
  email: "adviser@catalyst.seed",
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

const seedDevelopmentDemo = async (adviser: { id: bigint }) => {
  const password = await hashPassword(SEED_PASSWORD);

  const bsis = await db.program.findUniqueOrThrow({
    where: { slug: "bsis" },
  });

  const resumeRequirement = await db.requirement.findUniqueOrThrow({
    where: { slug: "resume" },
  });

  const createUser = async (data: {
    email: string;
    extensionName?: string;
    givenName: string;
    middleName?: string;
    role: "adviser" | "employer" | "student";
    slug: string;
    surname: string;
  }) => {
    const name = deriveDisplayName({
      extensionName: data.extensionName,
      givenName: data.givenName,
      middleName: data.middleName,
      surname: data.surname,
    });

    return await db.user.upsert({
      where: { slug: data.slug },
      create: {
        email: data.email,
        emailVerified: true,
        ...(data.extensionName && { extensionName: data.extensionName }),
        givenName: data.givenName,
        ...(data.middleName && { middleName: data.middleName }),
        name,
        role: data.role,
        slug: data.slug,
        status: "active",
        surname: data.surname,
      },
      update: {
        email: data.email,
        emailVerified: true,
        ...(data.extensionName && { extensionName: data.extensionName }),
        givenName: data.givenName,
        ...(data.middleName && { middleName: data.middleName }),
        name,
        role: data.role,
        status: "active",
        surname: data.surname,
      },
    });
  };

  const student = await createUser({
    email: "student@catalyst.seed",
    givenName: "Seed",
    role: "student",
    slug: "seed-student",
    surname: "Student",
  });

  const student2 = await createUser({
    email: "student2@catalyst.seed",
    givenName: "Second",
    role: "student",
    slug: "seed-student-2",
    surname: "Student",
  });

  const employer = await createUser({
    email: "employer@catalyst.seed",
    givenName: "Seed",
    role: "employer",
    slug: "seed-employer",
    surname: "Employer",
  });

  await Promise.all(
    [adviser, employer, student, student2].map(
      async (user) =>
        await db.account.upsert({
          where: {
            providerId_accountId: {
              accountId: String(user.id),
              providerId: "credential",
            },
          },
          create: {
            accountId: String(user.id),
            password,
            providerId: "credential",
            userId: user.id,
          },
          update: { password },
        })
    )
  );

  const createFile = async (data: {
    originalFilename: string;
    slug: string;
    storageKey: string;
    uploadedById: bigint;
  }) =>
    await db.file.upsert({
      where: { slug: data.slug },
      create: {
        mimeType: "application/pdf",
        originalFilename: data.originalFilename,
        sizeBytes: 1024,
        slug: data.slug,
        storageKey: data.storageKey,
        uploadedById: data.uploadedById,
      },
      update: {
        originalFilename: data.originalFilename,
        uploadedById: data.uploadedById,
      },
    });

  const resumeFile = await createFile({
    originalFilename: "seed-resume.pdf",
    slug: "seed-resume",
    storageKey: "seed/resume.pdf",
    uploadedById: student.id,
  });

  const proofFile = await createFile({
    originalFilename: "seed-proof-of-acceptance.pdf",
    slug: "seed-proof-of-acceptance",
    storageKey: "seed/proof-of-acceptance.pdf",
    uploadedById: student2.id,
  });

  const submissionFile = await createFile({
    originalFilename: "seed-submission.pdf",
    slug: "seed-submission-file",
    storageKey: "seed/submission.pdf",
    uploadedById: student.id,
  });

  await db.studentProfile.upsert({
    where: { userId: student.id },
    create: {
      resumeFileId: resumeFile.id,
      studentId: "20260001",
      userId: student.id,
    },
    update: { resumeFileId: resumeFile.id },
  });
  await db.studentProfile.upsert({
    where: { userId: student2.id },
    create: { studentId: "20260002", userId: student2.id },
    update: {},
  });
  await db.staffProfile.upsert({
    where: { userId: adviser.id },
    create: {
      employeeId: "EMP-SEED-001",
      slug: "seed-adviser-staff",
      userId: adviser.id,
    },
    update: { employeeId: "EMP-SEED-001" },
  });

  const term = await db.academicTerm.upsert({
    where: { slug: "seed-term" },
    create: {
      academicYear: "2026-2027",
      endDate: SEED_TERM_END,
      semester: "first",
      slug: "seed-term",
      startDate: SEED_TERM_START,
      status: "active",
    },
    update: {
      academicYear: "2026-2027",
      endDate: SEED_TERM_END,
      semester: "first",
      startDate: SEED_TERM_START,
      status: "active",
    },
  });

  const section = await db.section.upsert({
    where: { slug: "seed-section" },
    create: {
      generatedName: "BSIS4A",
      programId: bsis.id,
      sectionIdentifier: "A",
      slug: "seed-section",
      termId: term.id,
      yearLevel: 4,
    },
    update: {
      generatedName: "BSIS4A",
      programId: bsis.id,
      sectionIdentifier: "A",
      termId: term.id,
      yearLevel: 4,
    },
  });

  const enrollment = await db.enrollment.upsert({
    where: {
      studentId_termId: { studentId: student.id, termId: term.id },
    },
    create: {
      programId: bsis.id,
      sectionId: section.id,
      slug: "seed-enrollment",
      status: "enrolled",
      studentId: student.id,
      termId: term.id,
      yearLevel: 4,
    },
    update: {
      programId: bsis.id,
      sectionId: section.id,
      status: "enrolled",
      yearLevel: 4,
    },
  });

  await db.adviserAssignment.upsert({
    where: { slug: "seed-adviser-assignment" },
    create: {
      adviserId: adviser.id,
      assignedById: adviser.id,
      programId: bsis.id,
      sectionId: section.id,
      slug: "seed-adviser-assignment",
      status: "active",
      termId: term.id,
      yearLevel: 4,
    },
    update: { status: "active" },
  });

  const company = await db.company.upsert({
    where: { slug: "seed-company" },
    create: {
      address: "Seed Address 1, Bocaue, Bulacan",
      contactEmail: "contact@seed-company.example",
      contactPhone: "09000000000",
      employerUserId: employer.id,
      industry: "Information Technology",
      registeredName: "Seed Company LLC",
      slug: "seed-company",
      source: "employer_registered",
      status: "verified",
    },
    update: {
      address: "Seed Address 1, Bocaue, Bulacan",
      contactEmail: "contact@seed-company.example",
      contactPhone: "09000000000",
      employerUserId: employer.id,
      industry: "Information Technology",
      registeredName: "Seed Company LLC",
      source: "employer_registered",
      status: "verified",
    },
  });

  const posting = await db.posting.upsert({
    where: { slug: "seed-posting" },
    create: {
      availableSlots: 5,
      companyId: company.id,
      createdById: employer.id,
      deadline: SEED_DEADLINE,
      description: "Seed OJT internship posting for development data.",
      eligibleAllPrograms: true,
      location: "Bocaue, Bulacan",
      positionTitle: "Seed OJT Intern",
      publishedAt: SEED_TERM_START,
      slug: "seed-posting",
      status: "published",
      workArrangement: "onsite",
    },
    update: {
      availableSlots: 5,
      deadline: SEED_DEADLINE,
      description: "Seed OJT internship posting for development data.",
      eligibleAllPrograms: true,
      location: "Bocaue, Bulacan",
      positionTitle: "Seed OJT Intern",
      status: "published",
      workArrangement: "onsite",
    },
  });

  const application = await db.application.upsert({
    where: { slug: "seed-application" },
    create: {
      enrollmentId: enrollment.id,
      postingId: posting.id,
      resumeFileId: resumeFile.id,
      slug: "seed-application",
      status: "offered",
      studentId: student.id,
    },
    update: {
      enrollmentId: enrollment.id,
      resumeFileId: resumeFile.id,
      status: "offered",
    },
  });

  await db.offer.upsert({
    where: { slug: "seed-offer-expired" },
    create: {
      applicationId: application.id,
      expiresAt: SEED_EXPIRED_AT,
      offeredById: employer.id,
      respondedAt: SEED_EXPIRED_AT,
      slug: "seed-offer-expired",
      status: "expired",
    },
    update: { status: "expired" },
  });
  await db.offer.upsert({
    where: { slug: "seed-offer" },
    create: {
      applicationId: application.id,
      expiresAt: SEED_DEADLINE,
      offeredById: employer.id,
      slug: "seed-offer",
      status: "pending",
    },
    update: { expiresAt: SEED_DEADLINE, status: "pending" },
  });

  const externalRequest = await db.externalPlacementRequest.upsert({
    where: { slug: "seed-external-request" },
    create: {
      companyId: company.id,
      positionTitle: "Seed External Intern",
      proofOfAcceptanceFileId: proofFile.id,
      slug: "seed-external-request",
      status: "approved",
      studentId: student2.id,
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
    },
    update: {
      proofOfAcceptanceFileId: proofFile.id,
      status: "approved",
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
    },
  });

  const internalPlacement = await db.placement.upsert({
    where: { slug: "seed-placement-internal" },
    create: {
      adviserId: adviser.id,
      applicationId: application.id,
      companyId: company.id,
      enrollmentId: enrollment.id,
      officialStartDate: SEED_TERM_START,
      positionTitle: "Seed OJT Intern",
      postingId: posting.id,
      programId: bsis.id,
      requiredHoursSnapshot: 486,
      sectionId: section.id,
      slug: "seed-placement-internal",
      source: "internal",
      status: "active",
      studentId: student.id,
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
      workLocation: "Bocaue, Bulacan",
      workArrangement: "onsite",
    },
    update: {
      status: "active",
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
    },
  });

  await db.placement.upsert({
    where: { slug: "seed-placement-external" },
    create: {
      companyId: company.id,
      externalRequestId: externalRequest.id,
      positionTitle: "Seed External Intern",
      programId: bsis.id,
      requiredHoursSnapshot: 486,
      slug: "seed-placement-external",
      source: "external",
      status: "active",
      studentId: student2.id,
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
      workLocation: "Bocaue, Bulacan",
      workArrangement: "onsite",
    },
    update: {
      status: "active",
      supervisorContact: "supervisor@seed-company.example",
      supervisorName: "Seed Supervisor",
    },
  });

  const submission = await db.documentSubmission.upsert({
    where: { slug: "seed-submission" },
    create: {
      dueDate: SEED_DUE_DATE,
      placementId: internalPlacement.id,
      requirementId: resumeRequirement.id,
      reviewedAt: SEED_TERM_START,
      reviewedById: adviser.id,
      slug: "seed-submission",
      status: "approved",
      studentId: student.id,
      submittedAt: SEED_TERM_START,
    },
    update: {
      dueDate: SEED_DUE_DATE,
      reviewedById: adviser.id,
      status: "approved",
    },
  });

  const version = await db.documentSubmissionVersion.upsert({
    where: { slug: "seed-submission-v1" },
    create: {
      fileId: submissionFile.id,
      isCurrent: true,
      slug: "seed-submission-v1",
      submissionId: submission.id,
      submissionNotes: "Seed submission version.",
      uploadedById: student.id,
      versionNo: 1,
    },
    update: { fileId: submissionFile.id },
  });

  await db.documentSubmission.update({
    where: { slug: "seed-submission" },
    data: { approvedVersionId: version.id },
  });

  log(
    "Development demo: 2 students, 1 employer, 1 adviser credential, 1 company, 1 posting, 1 application, 2 offers, 2 placements, 1 approved submission"
  );
};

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

  if (!isProduction) {
    await seedDevelopmentDemo(systemAdviser);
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
