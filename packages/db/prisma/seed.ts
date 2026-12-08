import { createPrismaClient, pointsToLocalDatabase } from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

import { seedAcademics } from "./seed/academics";
import {
  seedAccounts,
  seedRoleAssignments,
  seedStudentProfiles,
} from "./seed/accounts";
import { seedCompanies } from "./seed/companies";
import { seedEngagement } from "./seed/engagement";
import { seedOjt } from "./seed/ojt";
import { seedOrganizations } from "./seed/organizations";
import { seedPlacements } from "./seed/placements";
import { seedPlatform } from "./seed/platform";
import {
  ADMIN,
  ADVISERS,
  AUDITORS,
  EMPLOYERS,
  STUDENTS,
} from "./seed/seed.fixture";
import { quoteIdentifier } from "./seed/utils";

class SeedFailed extends Data.TaggedError("SeedFailed")<{
  cause: unknown;
}> {}

const TRUNCATE_SQL = `
  TRUNCATE TABLE
    "accreditation",
    "account",
    "announcement",
    "application",
    "audit_event",
    "clearance_evidence",
    "clearance_submission",
    "company",
    "company_document",
    "company_membership",
    "completion",
    "course_enrollment",
    "data_subject_request",
    "document",
    "evaluation",
    "evaluation_score",
    "holiday",
    "institution",
    "interview",
    "invitation",
    "journal_entry",
    "match_feedback",
    "match_setting",
    "moa",
    "narrative_submission",
    "notification",
    "offer",
    "ojt_template",
    "outbox_event",
    "permission",
    "placement",
    "placement_clearance",
    "posting",
    "posting_skill",
    "practicum_course",
    "program",
    "rate_limit",
    "realtime_ping",
    "recruitment_evidence",
    "recruitment_review_conflict",
    "recruitment_review_request",
    "recruitment_submission",
    "role_permission",
    "section",
    "section_course",
    "session",
    "skill",
    "student_profile",
    "student_skill",
    "term",
    "terms_acceptance",
    "terms_version",
    "time_entry",
    "user",
    "user_role_assignment",
    "verification",
    "verification_case",
    "verification_case_document",
    "war_draft",
    "war_draft_day",
    "war_draft_time_range",
    "war_submission",
    "weekly_accomplishment_report",
    "weekly_report"
  RESTART IDENTITY CASCADE
`;

const COUNT_TABLES = [
  "user",
  "student_profile",
  "course_enrollment",
  "user_role_assignment",
  "company",
  "company_membership",
  "section",
  "section_course",
  "posting",
  "application",
  "interview",
  "offer",
  "placement_clearance",
  "placement",
  "time_entry",
  "weekly_report",
  "evaluation",
  "evaluation_score",
  "journal_entry",
  "war_submission",
  "narrative_submission",
  "skill",
  "student_skill",
  "posting_skill",
  "match_feedback",
  "recruitment_review_request",
  "recruitment_submission",
  "ojt_template",
] as const;

const COUNT_SQL = `${COUNT_TABLES.map(
  (table) =>
    `SELECT '${table}' AS table_name, count(*)::text AS row_count FROM ${quoteIdentifier(table)}`
).join("\nUNION ALL\n")}\nORDER BY table_name`;

const log = (message: string) => process.stdout.write(`${message}\n`);

const sampleLine = (label: string, email: string, name: string) =>
  `  ${label.padEnd(12)} ${email.padEnd(34)} ${name}`;

const printSampleAccounts = () => {
  log("Sample accounts:");

  for (const [index, student] of STUDENTS.slice(0, 5).entries()) {
    log(sampleLine(`student${index + 1}`, student.email, student.name));
  }

  for (const [index, employer] of EMPLOYERS.slice(0, 5).entries()) {
    log(sampleLine(`employer${index + 1}`, employer.email, employer.name));
  }

  for (const [index, adviser] of ADVISERS.slice(0, 5).entries()) {
    log(sampleLine(`adviser${index + 1}`, adviser.email, adviser.name));
  }

  for (const [index, auditor] of AUDITORS.slice(0, 2).entries()) {
    log(sampleLine(`auditor${index + 1}`, auditor.email, auditor.name));
  }

  log(sampleLine("admin", ADMIN.email, ADMIN.name));
};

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
const now = new Date();

const emptyDatabase = async () => {
  await db.$executeRawUnsafe(TRUNCATE_SQL);
};

const printTableCounts = async () => {
  const rows =
    await db.$queryRawUnsafe<{ row_count: string; table_name: string }[]>(
      COUNT_SQL
    );

  log("Table counts:");

  for (const row of rows) {
    log(`  ${row.table_name.padEnd(28)} ${row.row_count}`);
  }
};

const main = async () => {
  const startedAt = performance.now();

  log(`Seeding ${target} database`);
  await emptyDatabase();
  log("Cleared existing seed tables");

  const people = await seedAccounts(db);

  const accountCount =
    1 +
    people.advisers.length +
    people.auditors.length +
    people.employers.length +
    people.students.length;

  log(`Accounts: ${accountCount} users`);
  printSampleAccounts();

  const academics = await seedAcademics(db, people, now, {
    syntheticTargets: !isProduction,
  });

  log(
    `Academics: ${academics.programs.size} programs, ${academics.sections.size} sections, ${academics.sectionCourses.size} section courses`
  );

  const students = await seedStudentProfiles(db, people, academics);

  log(`Students: ${students.length} profiles and enrollments`);

  const { companies, employers } = await seedCompanies(db, people, now);

  log(`Companies: ${companies.size} companies, ${employers.length} employers`);

  await seedRoleAssignments(db, people, students, employers, academics, now);
  log("Role assignments: complete");

  await seedOrganizations(db, people, academics, companies, now);
  log("Organization records: complete");

  const engagement = await seedEngagement(
    db,
    academics,
    companies,
    students,
    now
  );

  log(
    `Engagement: ${engagement.postings.size} postings, ${engagement.applications.size} applications`
  );

  const placements = await seedPlacements(
    db,
    engagement.applications,
    companies,
    students,
    now
  );

  log(`Placements: ${placements.size} records`);

  if (!isProduction) {
    await seedOjt(
      db,
      { academics, companies, employers, people, placements },
      now
    );
    log("Development OJT data: complete");
  }

  await seedPlatform(
    db,
    people,
    students,
    engagement.applications,
    [...engagement.postings.values()],
    now
  );

  log("Platform data: complete");
  await printTableCounts();

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);

  log(`Seed data is ready in ${seconds}s`);
};

const exit = await Effect.runPromiseExit(
  Effect.tryPromise({
    catch: (cause) => new SeedFailed({ cause }),
    try: main,
  })
);

if (!Exit.isSuccess(exit)) {
  const raw: unknown = Cause.squash(exit.cause);

  const failure =
    raw instanceof SeedFailed ? raw : new SeedFailed({ cause: raw });

  const cause: unknown = failure.cause;
  const message = cause instanceof Error ? cause.message : String(cause);

  process.stderr.write(`Seed failed: ${message}\n`);
  process.exitCode = 1;
}

await db.$disconnect();
