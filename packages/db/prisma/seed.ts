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

const args = new Set(process.argv.slice(2));
const isProduction = args.has("--prod");
const isDevelopment = args.has("--dev");

if (isProduction && isDevelopment) {
  throw new Error("Choose one seed target: --dev or --prod");
}

const target = isProduction ? "production" : "development";
const connectionString = process.env.DATABASE_URL;

if (connectionString === undefined || connectionString.length === 0) {
  throw new Error("DATABASE_URL is not set");
}

if (
  !pointsToLocalDatabase(connectionString) &&
  process.env.NEON_BRANCH !== target
) {
  process.stderr.write(
    `Refuse to seed ${target}: NEON_BRANCH is ${process.env.NEON_BRANCH ?? "missing"}.\n`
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

const main = async () => {
  await emptyDatabase();

  const people = await seedAccounts(db);

  const academics = await seedAcademics(db, people, now, {
    syntheticTargets: !isProduction,
  });

  const students = await seedStudentProfiles(db, people, academics);
  const { companies, employers } = await seedCompanies(db, people, now);

  await seedRoleAssignments(db, people, students, employers, academics, now);
  await seedOrganizations(db, people, academics, companies, now);

  const engagement = await seedEngagement(
    db,
    academics,
    companies,
    students,
    now
  );

  const placements = await seedPlacements(
    db,
    engagement.applications,
    companies,
    students,
    now
  );

  if (!isProduction) {
    await seedOjt(
      db,
      { academics, companies, employers, people, placements },
      now
    );
  }

  await seedPlatform(
    db,
    people,
    students,
    engagement.applications,
    [...engagement.postings.values()],
    now
  );
};

const exit = await Effect.runPromiseExit(
  Effect.tryPromise({
    catch: (cause) => new SeedFailed({ cause }),
    try: main,
  })
);

if (Exit.isSuccess(exit)) {
  process.stdout.write("Seed data is ready.\n");
} else {
  const raw: unknown = Cause.squash(exit.cause);

  const failure =
    raw instanceof SeedFailed ? raw : new SeedFailed({ cause: raw });

  const cause: unknown = failure.cause;
  const message = cause instanceof Error ? cause.message : String(cause);

  process.stderr.write(`Seed failed: ${message}\n`);
  process.exitCode = 1;
}

await db.$disconnect();
