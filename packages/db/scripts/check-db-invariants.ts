import { createPrismaClient } from "@db/index";
import type { Database } from "@db/index";
import { Cause, Data, Effect, Exit } from "effect";

class InvariantCheckFailed extends Data.TaggedError("InvariantCheckFailed")<{
  cause: unknown;
  rollback: boolean;
}> {}

interface GuardCase {
  name: string;
  sql: string;
}

interface Statement {
  $executeRawUnsafe: (sql: string) => Promise<number>;
}

interface GuardResult {
  name: string;
  rejected: boolean;
}

const warDocument = `(
  SELECT d."id" FROM "document" d
  WHERE d."id" NOT IN (SELECT "documentId" FROM "war_submission")
  LIMIT 1
)`;

const narrativeDocument = `(
  SELECT d."id" FROM "document" d
  WHERE d."id" NOT IN (SELECT "documentId" FROM "narrative_submission")
  LIMIT 1
)`;

const recordedWar = `(SELECT "id" FROM "war_submission" WHERE "status" = 'recorded' LIMIT 1)`;
const recordedReport = `(SELECT "reportId" FROM "war_submission" WHERE "status" = 'recorded' LIMIT 1)`;
const recordedPlacement = `(SELECT "placementId" FROM "war_submission" WHERE "status" = 'recorded' LIMIT 1)`;

const GUARD_CASES: readonly GuardCase[] = [
  {
    name: "one signed WAR file per placement",
    sql: `INSERT INTO "war_submission" ("id", "reportId", "placementId", "revision", "documentId", "contentSha256", "submittedById", "status")
      SELECT 'check-duplicate-signed-file', target."id", target."placementId", 1, ${warDocument}, signed."contentSha256", signed."submittedById", 'in_review'
      FROM "war_submission" signed
      JOIN "weekly_accomplishment_report" self ON self."id" = signed."reportId"
      JOIN "weekly_accomplishment_report" target
        ON target."placementId" = self."placementId" AND target."id" <> self."id"
      WHERE signed."status" = 'recorded'
        AND NOT EXISTS (
          SELECT 1 FROM "war_submission" other WHERE other."reportId" = target."id"
        )
      LIMIT 1`,
  },
  {
    name: "one recorded submission per week",
    sql: `INSERT INTO "war_submission" ("id", "reportId", "placementId", "revision", "documentId", "contentSha256", "submittedById", "status", "recordedMinutes", "decidedById", "decidedAt")
      VALUES ('check-second-recorded', ${recordedReport}, ${recordedPlacement}, 98, ${warDocument}, repeat('a', 64), 'check', 'recorded', 60, 'check', now())`,
  },
  {
    name: "WAR file matches the placement of its week",
    sql: `INSERT INTO "war_submission" ("id", "reportId", "placementId", "revision", "documentId", "contentSha256", "submittedById", "status")
      SELECT 'check-placement-mismatch', report."id", other."id", 97, ${warDocument}, repeat('b', 64), 'check', 'in_review'
      FROM "weekly_accomplishment_report" report
      JOIN "placement" other ON other."id" <> report."placementId"
      LIMIT 1`,
  },
  {
    name: "recorded minutes fit inside one week",
    sql: `UPDATE "war_submission" SET "recordedMinutes" = 10081 WHERE "id" = ${recordedWar}`,
  },
  {
    name: "clearance decision follows its submission",
    sql: `UPDATE "clearance_submission"
      SET "decidedAt" = "submittedAt" - interval '1 day'
      WHERE "id" = (SELECT "id" FROM "clearance_submission" WHERE "decidedAt" IS NOT NULL LIMIT 1)`,
  },
  {
    name: "WAR decision follows its submission",
    sql: `UPDATE "war_submission"
      SET "decidedAt" = "submittedAt" - interval '1 day'
      WHERE "id" = ${recordedWar}`,
  },
  {
    name: "draft shifts do not overlap",
    sql: `INSERT INTO "war_draft_time_range" ("id", "dayId", "startMinute", "endMinute")
      SELECT 'check-overlap-shift', "dayId", "startMinute" + 30, "endMinute" + 30
      FROM "war_draft_time_range"
      WHERE "endMinute" + 30 <= 1440
      LIMIT 1`,
  },
  {
    name: "narrative acceptance meets the target",
    sql: `UPDATE "narrative_submission"
      SET "status" = 'accepted', "recordedMinutes" = 60, "targetMinutes" = 25800,
          "decidedById" = 'check', "decidedAt" = now(), "returnReason" = NULL
      WHERE "id" = (SELECT "id" FROM "narrative_submission" WHERE "status" = 'returned' LIMIT 1)`,
  },
  {
    name: "one open narrative report per placement",
    sql: `INSERT INTO "narrative_submission" ("id", "placementId", "revision", "documentId", "submittedById", "status")
      VALUES ('check-second-narrative', (SELECT "placementId" FROM "narrative_submission" WHERE "status" = 'in_review' LIMIT 1), 99, ${narrativeDocument}, 'check', 'in_review')`,
  },
  {
    name: "one pending folder per enrollment",
    sql: `INSERT INTO "placement_clearance" ("id", "enrollmentId", "adviserId", "applicationId", "companyId", "status", "updatedAt")
      SELECT 'check-second-pending', folder."enrollmentId", folder."adviserId", NULL, folder."companyId", 'pending', now()
      FROM "placement_clearance" folder
      WHERE folder."status" = 'pending'
      LIMIT 1`,
  },
  {
    name: "WAR weeks do not overlap",
    sql: `INSERT INTO "weekly_accomplishment_report" ("id", "placementId", "weekStart", "weekEnd", "weekNumber", "updatedAt")
      SELECT 'check-overlap-week', report."placementId", report."weekStart" + 1, report."weekEnd" + 1, 999, now()
      FROM "weekly_accomplishment_report" report
      LIMIT 1`,
  },
];

const runCases = async (transaction: Statement, index: number) => {
  const item = GUARD_CASES[index];

  if (item === undefined) {
    return;
  }

  results.push(await runCase(transaction, index, item));
  await runCases(transaction, index + 1);
};

const runCase = async (
  transaction: Statement,
  index: number,
  item: GuardCase
) => {
  const savepoint = `guard_case_${index}`;

  await transaction.$executeRawUnsafe(`SAVEPOINT ${savepoint}`);

  const exit = await Effect.runPromiseExit(
    Effect.tryPromise({
      catch: (cause) => new InvariantCheckFailed({ cause, rollback: false }),
      try: async () => await transaction.$executeRawUnsafe(item.sql),
    })
  );

  await transaction.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${savepoint}`);

  return { name: item.name, rejected: Exit.isFailure(exit) };
};

const countRows = async (db: Pick<Database, "$queryRawUnsafe">) => {
  const rows = await db.$queryRawUnsafe<{ guard_rows: bigint | number }[]>(
    `SELECT (
       (SELECT COUNT(*) FROM "war_submission") +
       (SELECT COUNT(*) FROM "narrative_submission") +
       (SELECT COUNT(*) FROM "placement_clearance") +
       (SELECT COUNT(*) FROM "weekly_accomplishment_report")
     ) AS guard_rows`
  );

  return Number(rows[0]?.guard_rows ?? 0);
};

const connectionString = process.env["DATABASE_URL"];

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
      await db.$transaction(async (transaction) => {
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

await db.$disconnect();

if (accepted.length > 0 || !rolledBack || rowsAfter !== rowsBefore) {
  process.stderr.write(
    `${accepted.length} guard case(s) were accepted by the database.\n`
  );
  process.exitCode = 1;
}
