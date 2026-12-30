import { createPrismaClient } from "@db/index";
import type { Database, DatabaseClient } from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

class InvariantCheckFailed extends Data.TaggedError("InvariantCheckFailed")<{
  cause: unknown;
  rollback: boolean;
}> {}

interface GuardCase {
  name: string;
  sql: string;
}

type TransactionContext = Parameters<Parameters<Database["transaction"]>[0]>[0];

interface GuardResult {
  name: string;
  rejected: boolean;
}

const student = `(SELECT "id" FROM "users" WHERE "role" = 'student' ORDER BY "id" LIMIT 1)`;
const employer = `(SELECT "id" FROM "users" WHERE "role" = 'company_representative' ORDER BY "id" LIMIT 1)`;
const company = `(SELECT "id" FROM "companies" ORDER BY "id" LIMIT 1)`;
const program = `(SELECT "id" FROM "programs" ORDER BY "id" LIMIT 1)`;
const proofFile = `(SELECT "id" FROM "files" ORDER BY "id" LIMIT 1)`;

const placementInsert = (slug: string) => `
  INSERT INTO "placements" ("slug", "student_id", "source", "company_id", "program_id", "position_title", "required_hours_snapshot", "status")
  VALUES ('${slug}', ${student}, 'internal', ${company}, ${program}, 'Check placement', 300, 'active')
  RETURNING "id"`;

const GUARD_CASES: readonly GuardCase[] = [
  {
    name: "one active admin per institution",
    sql: `WITH admin AS (
        SELECT slug, name, given_name, surname FROM "users" WHERE "role" = 'admin' ORDER BY "id" LIMIT 1
      ), institution AS (
        SELECT "id" FROM "institutions" ORDER BY "id" LIMIT 1
      ), first AS (
        INSERT INTO "users" ("slug", "name", "email", "given_name", "surname", "role", "status", "institution_id")
        SELECT slug || '-check', name, email || '-check', given_name, surname, 'admin', 'active', "id" FROM admin, institution
        RETURNING "id"
      )
      INSERT INTO "users" ("slug", "name", "email", "given_name", "surname", "role", "status", "institution_id")
      SELECT slug || '-check-2', name, email || '-check-2', given_name, surname, 'admin', 'active', "id" FROM admin, institution`,
  },
  {
    name: "one active term per institution",
    sql: `INSERT INTO "academic_terms" ("slug", "institution_id", "academic_year", "semester", "start_date", "end_date", "status")
      SELECT slug || '-check', "institution_id", "academic_year",
        CASE "semester" WHEN 'first' THEN 'second' ELSE 'first' END,
        "start_date", "end_date", 'active'
      FROM "academic_terms" WHERE "status" = 'active' ORDER BY "id" LIMIT 1`,
  },
  {
    name: "no duplicate active adviser assignment",
    sql: `INSERT INTO "adviser_assignments" ("slug", "adviser_id", "term_id", "program_id", "year_level", "section_id", "status", "assigned_by_id")
      SELECT slug || '-check', "adviser_id", "term_id", "program_id", "year_level", "section_id", 'active', "assigned_by_id"
      FROM "adviser_assignments" WHERE "status" = 'active' ORDER BY "id" LIMIT 1`,
  },
  {
    name: "one current requirement per scope",
    sql: `INSERT INTO "requirements" ("slug", "name", "scope_term_id", "scope_program_id", "scope_year_level", "scope_section_id", "stage", "frequency", "is_current", "status", "created_by_id")
      SELECT slug || '-check', "name", "scope_term_id", "scope_program_id", "scope_year_level", "scope_section_id", "stage", "frequency", true, 'active', "created_by_id"
      FROM "requirements" WHERE "is_current" AND "status" = 'active' ORDER BY "id" LIMIT 1`,
  },
  {
    name: "one ongoing placement per student",
    sql: `WITH first AS (${placementInsert("check-placement-first")})
      ${placementInsert("check-placement-second")}`,
  },
  {
    name: "one ongoing application per student and posting",
    sql: `WITH posting AS (
        INSERT INTO "postings" ("slug", "company_id", "created_by_id", "position_title", "description", "location", "work_arrangement", "available_slots", "deadline", "status")
        VALUES ('check-posting', ${company}, ${employer}, 'Check posting', 'Check', 'Check', 'onsite', 1, CURRENT_DATE + 30, 'published')
        RETURNING "id"
      ), first AS (
        INSERT INTO "applications" ("slug", "student_id", "posting_id", "status")
        SELECT 'check-application-first', ${student}, "id", 'submitted' FROM posting
        RETURNING "id"
      )
      INSERT INTO "applications" ("slug", "student_id", "posting_id", "status")
      SELECT 'check-application-second', ${student}, "id", 'submitted' FROM posting`,
  },
  {
    name: "one live offer per application",
    sql: `WITH posting AS (
        INSERT INTO "postings" ("slug", "company_id", "created_by_id", "position_title", "description", "location", "work_arrangement", "available_slots", "deadline", "status")
        VALUES ('check-offer-posting', ${company}, ${employer}, 'Check posting', 'Check', 'Check', 'onsite', 1, CURRENT_DATE + 30, 'published')
        RETURNING "id"
      ), application AS (
        INSERT INTO "applications" ("slug", "student_id", "posting_id", "status")
        SELECT 'check-offer-application', ${student}, "id", 'offered' FROM posting
        RETURNING "id"
      ), first AS (
        INSERT INTO "offers" ("slug", "application_id", "offered_by_id", "status")
        SELECT 'check-offer-first', "id", ${employer}, 'pending' FROM application
        RETURNING "id"
      )
      INSERT INTO "offers" ("slug", "application_id", "offered_by_id", "status")
      SELECT 'check-offer-second', "id", ${employer}, 'pending' FROM application`,
  },
  {
    name: "one ongoing external request per student",
    sql: `WITH first AS (
        INSERT INTO "external_placement_requests" ("slug", "student_id", "company_id", "position_title", "proof_of_acceptance_file_id", "status")
        VALUES ('check-external-first', ${student}, ${company}, 'Check external', ${proofFile}, 'submitted')
        RETURNING "id"
      )
      INSERT INTO "external_placement_requests" ("slug", "student_id", "company_id", "position_title", "proof_of_acceptance_file_id", "status")
      VALUES ('check-external-second', ${student}, ${company}, 'Check external', ${proofFile}, 'submitted')`,
  },
  {
    name: "approved time records do not overlap",
    sql: `WITH placement AS (${placementInsert("check-time-placement")})
      , first AS (
        INSERT INTO "time_records" ("slug", "placement_id", "student_id", "work_date", "time_in", "time_out", "rendered_minutes", "status")
        SELECT 'check-time-first', "id", ${student}, CURRENT_DATE, CURRENT_DATE + interval '1 hour', CURRENT_DATE + interval '3 hours', 120, 'approved'
        FROM placement
        RETURNING "id"
      )
      INSERT INTO "time_records" ("slug", "placement_id", "student_id", "work_date", "time_in", "time_out", "rendered_minutes", "status")
      SELECT 'check-time-second', "id", ${student}, CURRENT_DATE, CURRENT_DATE + interval '2 hours', CURRENT_DATE + interval '4 hours', 120, 'approved'
      FROM placement`,
  },
];

const rawPlan = (client: Pick<DatabaseClient, "raw">, sql: string) => {
  const template: TemplateStringsArray = Object.assign([sql], { raw: [sql] });

  return client.raw.sql(template).affectedCount().build();
};

const runCases = async (transaction: TransactionContext, index: number) => {
  const item = GUARD_CASES[index];

  if (item === undefined) {
    return;
  }

  results.push(await runCase(transaction, item));
  await runCases(transaction, index + 1);
};

const runCase = async (transaction: TransactionContext, item: GuardCase) => {
  const exit = await Effect.runPromiseExit(
    Effect.tryPromise({
      catch: (cause) => new InvariantCheckFailed({ cause, rollback: false }),
      try: async () => {
        await transaction.transaction(async (inner) => {
          await inner.execute(rawPlan(inner, item.sql));
        });
      },
    })
  );

  return { name: item.name, rejected: Exit.isFailure(exit) };
};

const countRows = async (db: Pick<DatabaseClient, "raw" | "query">) => {
  const sql = `SELECT (
       (SELECT COUNT(*) FROM "placements") +
       (SELECT COUNT(*) FROM "applications") +
       (SELECT COUNT(*) FROM "offers") +
       (SELECT COUNT(*) FROM "external_placement_requests") +
       (SELECT COUNT(*) FROM "time_records")
     ) AS guard_rows`;

  const template: TemplateStringsArray = Object.assign([sql], { raw: [sql] });

  const rows = await db.query(
    db.raw.sql(template).returnsRow({ guard_rows: "pg/int8@1" }).build()
  );

  return Number(rows[0]?.guard_rows ?? 0);
};

const readEnv = (name: string) => process.env[name];

const connectionString = readEnv("DATABASE_URL");

if (connectionString === undefined || connectionString === "") {
  throw new Error("DATABASE_URL is not set");
}

const db = createPrismaClient({ DATABASE_URL: connectionString });

const rollbackAfterChecks = new InvariantCheckFailed({
  cause: "Rollback after the guard checks",
  rollback: true,
});

const results: GuardResult[] = [];
const rowsBefore = await countRows(db);

const transactionExit = await Effect.runPromiseExit(
  Effect.tryPromise({
    catch: (cause) =>
      cause === rollbackAfterChecks
        ? cause
        : new InvariantCheckFailed({ cause, rollback: false }),
    try: async () =>
      await db.transaction(async (transaction) => {
        await runCases(transaction, 0);

        throw rollbackAfterChecks;
      }),
  })
);

const rolledBack =
  Exit.isFailure(transactionExit) &&
  Cause.squash(transactionExit.cause) === rollbackAfterChecks;

const rowsAfter = await countRows(db);
const accepted = results.filter((result) => !result.rejected);

for (const result of results) {
  process.stdout.write(`${result.rejected ? "ok  " : "FAIL"} ${result.name}\n`);
}

process.stdout.write(
  `${rolledBack && rowsAfter === rowsBefore ? "ok  " : "FAIL"} checks rolled back (${rowsBefore} rows)\n`
);

await db.close();

if (accepted.length > 0 || !rolledBack || rowsAfter !== rowsBefore) {
  process.stderr.write(
    `${accepted.length} guard case(s) were accepted by the database.\n`
  );
  process.exitCode = 1;
}
