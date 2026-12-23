import { readFile } from "node:fs/promises";

import { pointsToLocalDatabase } from "@db/index";
import type { Database } from "@db/index";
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

type TransactionClient = Parameters<Parameters<Database["$transaction"]>[0]>[0];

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

const DEMO_SEED_LOCK =
  "SELECT pg_advisory_xact_lock(hashtext('catalyst-v2-demo-seed'), 1701)";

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
    db.user.count({ where: { slug: DEMO_STUDENT_MARKER } }),
    db.user.count({ where: { slug: { startsWith: DEMO_STUDENT_PREFIX } } }),
    db.placement.count({
      where: { slug: { startsWith: DEMO_PLACEMENT_PREFIX } },
    }),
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

const isCompleteBase = <E>(client: Database, fail: Fail<E>) =>
  Effect.gen(function* checkBaseSeed() {
    const checks = [
      yield* tryCount(
        client.user.count({ where: { slug: "seed-admin" } }),
        fail
      ),
      yield* tryCount(
        client.user.count({ where: { slug: "seed-adviser" } }),
        fail
      ),
      yield* tryCount(
        client.user.count({ where: { slug: "scenario-adviser" } }),
        fail
      ),
      yield* tryCount(
        client.user.count({ where: { slug: "scenario-student" } }),
        fail
      ),
      yield* tryCount(
        client.institution.count({ where: { slug: "main" } }),
        fail
      ),
      yield* tryCount(
        client.academicTerm.count({ where: { slug: "seed-term" } }),
        fail
      ),
      yield* tryCount(
        client.company.count({ where: { slug: "scenario-company" } }),
        fail
      ),
      yield* tryCount(
        client.posting.count({ where: { slug: "scenario-posting" } }),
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
  tx: TransactionClient,
  statements: readonly string[],
  fail: Fail<E>
) =>
  Effect.gen(function* applyDemoSql() {
    yield* Effect.tryPromise({
      catch: fail,
      try: async () => await tx.$executeRawUnsafe(DEMO_SEED_LOCK),
    });

    const before = yield* readDemoStatusFromCounts(
      tx.user.count({ where: { slug: DEMO_STUDENT_MARKER } }),
      tx.user.count({
        where: { slug: { startsWith: DEMO_STUDENT_PREFIX } },
      }),
      tx.placement.count({
        where: { slug: { startsWith: DEMO_PLACEMENT_PREFIX } },
      }),
      fail
    );

    if (isDemoComplete(before)) {
      return "skipped" as const;
    }

    if (!isDemoAbsent(before)) {
      return yield* Effect.fail(fail(new Error(partialDemoMessage(before))));
    }

    for (const statement of statements) {
      yield* Effect.tryPromise({
        catch: fail,
        try: async () => await tx.$executeRawUnsafe(statement),
      });
    }

    const after = yield* readDemoStatusFromCounts(
      tx.user.count({ where: { slug: DEMO_STUDENT_MARKER } }),
      tx.user.count({
        where: { slug: { startsWith: DEMO_STUDENT_PREFIX } },
      }),
      tx.placement.count({
        where: { slug: { startsWith: DEMO_PLACEMENT_PREFIX } },
      }),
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

export const seedVolume = <E>(db: Database, fail: Fail<E>) =>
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

    return yield* Effect.tryPromise({
      catch: fail,
      try: async () =>
        await db.$transaction(
          async (tx) => {
            const txExit = await Effect.runPromiseExitWith(context)(
              applyDemoStatements(tx, statements, fail)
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
