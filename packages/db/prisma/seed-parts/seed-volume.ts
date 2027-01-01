import { readFile } from "node:fs/promises";

import { pointsToLocalDatabase } from "@db/index";
import type { Database, DatabaseClient } from "@db/index";
import { Cause, Effect, Exit } from "effect";

export interface DemoSeedStatus {
  markerCount: number;
  placementCount: number;
  studentCount: number;
}

export interface SeedState {
  baseComplete: boolean;
  demo: DemoSeedStatus;
}

type Fail<E> = (cause: unknown) => E;

const ignoreLog = (message: string) => message.length;

const DEMO_DIRECTORY = new URL("../demo/", import.meta.url);

const DEMO_SQL_FILES = [
  "01-identity.sql",
  "02-placement.sql",
  "03-documents.sql",
  "04-governance.sql",
] as const;

const DEMO_STUDENT_MARKER = "demo10-student-1";
const DEMO_STUDENT_PREFIX = "demo10-student-";
const DEMO_PLACEMENT_PREFIX = "demo10-placement-";
const EXPECTED_MARKER_COUNT = 1;
const EXPECTED_STUDENT_COUNT = 500;
const EXPECTED_PLACEMENT_COUNT = 200;

const STATEMENT_START = /^(?<statement>INSERT|WITH|UPDATE)\b/u;

const isStatementStart = (line: string) => STATEMENT_START.test(line);

const nextNonEmptyLine = (lines: readonly string[], from: number) => {
  for (let index = from; index < lines.length; index += 1) {
    const line = lines[index];

    if (line !== undefined && line.trim() !== "") {
      return line;
    }
  }

  return null;
};

export const splitDemoSqlStatements = (sql: string) => {
  const lines = sql.split("\n");
  const statements: string[] = [];
  let current: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";

    current.push(line);

    if (!line.trimEnd().endsWith(";")) {
      continue;
    }

    const next = nextNonEmptyLine(lines, index + 1);

    if (next === null || isStatementStart(next)) {
      const statement = current.join("\n").trim();

      if (statement !== "") {
        statements.push(statement);
      }

      current = [];
    }
  }

  const trailing = current.join("\n").trim();

  if (trailing !== "") {
    statements.push(trailing);
  }

  return statements;
};

const countStatementStarts = (sql: string) => {
  let count = 0;
  let seenLine = false;
  let previousWasTerminal = false;

  for (const line of sql.split("\n")) {
    if (line.trim() === "") {
      continue;
    }

    if (isStatementStart(line) && (!seenLine || previousWasTerminal)) {
      count += 1;
    }

    seenLine = true;
    previousWasTerminal = line.trimEnd().endsWith(";");
  }

  return count;
};

const extractStatements = <E>(fileName: string, sql: string, fail: Fail<E>) =>
  Effect.gen(function* extractDemoStatements() {
    const statements = splitDemoSqlStatements(sql);
    const expected = countStatementStarts(sql);

    const valid =
      expected > 0 &&
      statements.length === expected &&
      statements.every(
        (statement) => statement.endsWith(";") && isStatementStart(statement)
      );

    if (!valid) {
      return yield* Effect.fail(
        fail(
          new Error(
            `Demo SQL extraction failed for ${fileName}: expected ${expected} statements and extracted ${statements.length}.`
          )
        )
      );
    }

    return statements;
  });

const readDemoStatements = <E>(fail: Fail<E>) =>
  Effect.gen(function* readDemoSqlFiles() {
    const files = yield* Effect.forEach(
      DEMO_SQL_FILES,
      (fileName) =>
        Effect.tryPromise({
          catch: fail,
          try: async () =>
            await readFile(new URL(fileName, DEMO_DIRECTORY), "utf-8"),
        }).pipe(Effect.map((sql) => ({ fileName, sql }))),
      { concurrency: 1 }
    );

    const perFile = yield* Effect.forEach(
      files,
      ({ fileName, sql }) => extractStatements(fileName, sql, fail),
      { concurrency: 1 }
    );

    return perFile.flat();
  });

const rawStatementPlan = (client: Pick<DatabaseClient, "raw">, sql: string) => {
  const template: TemplateStringsArray = Object.assign([sql], { raw: [sql] });

  return client.raw.sql(template).affectedCount().build();
};

const countWhere = async (query: PromiseLike<{ total: number }>) => {
  const row = await query;

  return row.total;
};

const tryCount = <E>(count: PromiseLike<number>, fail: Fail<E>) =>
  Effect.tryPromise({
    catch: fail,
    try: async () => await count,
  });

const readDemoStatusFromCounts = <E>(
  markerCount: PromiseLike<number>,
  studentCount: PromiseLike<number>,
  placementCount: PromiseLike<number>,
  fail: Fail<E>
) =>
  Effect.gen(function* readDemoCounts() {
    const marker = yield* tryCount(markerCount, fail);
    const students = yield* tryCount(studentCount, fail);
    const placements = yield* tryCount(placementCount, fail);

    return {
      markerCount: marker,
      placementCount: placements,
      studentCount: students,
    };
  });

const readDemoStatus = <E>(db: Database, fail: Fail<E>) =>
  readDemoStatusFromCounts(
    countWhere(
      db.orm.public.User.where({ slug: DEMO_STUDENT_MARKER }).aggregate(
        (a) => ({ total: a.count() })
      )
    ),
    countWhere(
      db.orm.public.User.where((u) =>
        u.slug.like(`${DEMO_STUDENT_PREFIX}%`)
      ).aggregate((a) => ({ total: a.count() }))
    ),
    countWhere(
      db.orm.public.Placement.where((p) =>
        p.slug.like(`${DEMO_PLACEMENT_PREFIX}%`)
      ).aggregate((a) => ({ total: a.count() }))
    ),
    fail
  );

export const isDemoComplete = (status: DemoSeedStatus) =>
  status.markerCount === EXPECTED_MARKER_COUNT &&
  status.studentCount === EXPECTED_STUDENT_COUNT &&
  status.placementCount === EXPECTED_PLACEMENT_COUNT;

export const isDemoAbsent = (status: DemoSeedStatus) =>
  status.markerCount === 0 &&
  status.studentCount === 0 &&
  status.placementCount === 0;

export const describeDemoStatus = (status: DemoSeedStatus) =>
  `marker=${status.markerCount} students=${status.studentCount} placements=${status.placementCount}`;

export const partialDemoMessage = (status: DemoSeedStatus) =>
  `Refusing to seed the demo volume because the demo data is partial or inconsistent (${describeDemoStatus(status)}); expected marker=${EXPECTED_MARKER_COUNT} students=${EXPECTED_STUDENT_COUNT} placements=${EXPECTED_PLACEMENT_COUNT} or no demo data. Reset the local neondb database or restore the missing demo rows manually.`;

export const failOnPartialDemo = <E>(status: DemoSeedStatus, fail: Fail<E>) =>
  Effect.gen(function* failOnPartialDemoEffect() {
    if (!isDemoAbsent(status) && !isDemoComplete(status)) {
      return yield* Effect.fail(fail(new Error(partialDemoMessage(status))));
    }

    return "ok" as const;
  });

const isCompleteBase = <E>(client: DatabaseClient, fail: Fail<E>) =>
  Effect.gen(function* checkBaseSeed() {
    const checks = [
      yield* tryCount(
        countWhere(
          client.orm.public.User.where({ slug: "seed-admin" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.User.where({ slug: "seed-adviser" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.User.where({ slug: "scenario-adviser" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.User.where({ slug: "scenario-student" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.Institution.where({ slug: "main" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.AcademicTerm.where({ slug: "seed-term" }).aggregate(
            (a) => ({ total: a.count() })
          )
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.Company.where({
            slug: "scenario-company",
          }).aggregate((a) => ({ total: a.count() }))
        ),
        fail
      ),
      yield* tryCount(
        countWhere(
          client.orm.public.Posting.where({
            slug: "scenario-posting",
          }).aggregate((a) => ({ total: a.count() }))
        ),
        fail
      ),
    ];

    return checks.every((count) => count > 0);
  });

export const readSeedState = <E>(db: Database, fail: Fail<E>) =>
  Effect.gen(function* readSeedStateCounts() {
    const demo = yield* readDemoStatus(db, fail);
    const baseComplete = yield* isCompleteBase(db, fail);

    return { baseComplete, demo };
  });

const readEnv = (name: string) => process.env[name];

const isProductionValue = (value: string | undefined) =>
  value !== undefined &&
  (value.toLowerCase() === "prod" || value.toLowerCase() === "production");

export const isLocalVolumeDatabase = (connectionString: string) => {
  if (
    !URL.canParse(connectionString) ||
    !pointsToLocalDatabase(connectionString) ||
    new URL(connectionString).pathname !== "/neondb"
  ) {
    return false;
  }

  return ![
    readEnv("NODE_ENV"),
    readEnv("APP_ENV"),
    readEnv("VARLOCK_ENV"),
    readEnv("ENVIRONMENT"),
  ].some(isProductionValue);
};

const applyDemoStatements = <E>(
  tx: DatabaseClient,
  statements: readonly string[],
  fail: Fail<E>,
  log: (message: string) => void = ignoreLog
) =>
  Effect.gen(function* applyDemoSql() {
    yield* Effect.tryPromise({
      catch: fail,
      try: async () =>
        await tx.execute(
          tx.raw
            .sql`SELECT pg_advisory_xact_lock(hashtext('catalyst-v2-demo-seed'), 1701)`
            .affectedCount()
            .build()
        ),
    });

    const before = yield* readDemoStatusFromCounts(
      countWhere(
        tx.orm.public.User.where({ slug: DEMO_STUDENT_MARKER }).aggregate(
          (a) => ({ total: a.count() })
        )
      ),
      countWhere(
        tx.orm.public.User.where((u) =>
          u.slug.like(`${DEMO_STUDENT_PREFIX}%`)
        ).aggregate((a) => ({ total: a.count() }))
      ),
      countWhere(
        tx.orm.public.Placement.where((p) =>
          p.slug.like(`${DEMO_PLACEMENT_PREFIX}%`)
        ).aggregate((a) => ({ total: a.count() }))
      ),
      fail
    );

    if (isDemoComplete(before)) {
      return "skipped" as const;
    }

    if (!isDemoAbsent(before)) {
      return yield* Effect.fail(fail(new Error(partialDemoMessage(before))));
    }

    for (const [index, statement] of statements.entries()) {
      log(`Demo volume: statement ${index + 1}/${statements.length}.`);

      yield* Effect.tryPromise({
        catch: fail,
        try: async () => await tx.execute(rawStatementPlan(tx, statement)),
      });
    }

    const after = yield* readDemoStatusFromCounts(
      countWhere(
        tx.orm.public.User.where({ slug: DEMO_STUDENT_MARKER }).aggregate(
          (a) => ({ total: a.count() })
        )
      ),
      countWhere(
        tx.orm.public.User.where((u) =>
          u.slug.like(`${DEMO_STUDENT_PREFIX}%`)
        ).aggregate((a) => ({ total: a.count() }))
      ),
      countWhere(
        tx.orm.public.Placement.where((p) =>
          p.slug.like(`${DEMO_PLACEMENT_PREFIX}%`)
        ).aggregate((a) => ({ total: a.count() }))
      ),
      fail
    );

    if (!isDemoComplete(after)) {
      return yield* Effect.fail(
        fail(
          new Error(
            `Demo seed validation failed before commit (${describeDemoStatus(after)}); expected marker=${EXPECTED_MARKER_COUNT} students=${EXPECTED_STUDENT_COUNT} placements=${EXPECTED_PLACEMENT_COUNT}. The demo transaction was rolled back.`
          )
        )
      );
    }

    return "seeded" as const;
  });

export const seedVolume = <E>(
  db: Database,
  fail: Fail<E>,
  log: (message: string) => void = ignoreLog
) =>
  Effect.gen(function* seedDemoVolume() {
    const before = yield* readDemoStatus(db, fail);

    if (isDemoComplete(before)) {
      return "skipped" as const;
    }

    if (!isDemoAbsent(before)) {
      return yield* Effect.fail(fail(new Error(partialDemoMessage(before))));
    }

    const statements = yield* readDemoStatements(fail);
    const context = yield* Effect.context();

    log(`Demo volume: applying ${statements.length} statements.`);

    return yield* Effect.tryPromise({
      catch: fail,
      try: async () =>
        await db.transaction(
          async (tx) => {
            const txExit = await Effect.runPromiseExitWith(context)(
              applyDemoStatements(tx, statements, fail, log)
            );

            if (Exit.isFailure(txExit)) {
              const failure = Cause.squash(txExit.cause);

              const error =
                failure instanceof Error ? failure : new Error(String(failure));

              return await Promise.reject(error);
            }

            return txExit.value;
          },
          { timeout: 120_000 }
        ),
    });
  });
