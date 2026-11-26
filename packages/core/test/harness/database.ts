import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@catalyst-v2/db";
import { ManagedRuntime } from "effect";
import type { Effect } from "effect";

import type { AppLayerOptions, AppServices } from "../../src/layers";
import { createAppLayer } from "../../src/layers";
import { testDatabaseUrl } from "./env";

/**
 * Prisma exposes no transaction client type that models the rollback
 * transaction. The test passes one object that answers both shapes: the model
 * delegates of the transaction, and a $transaction call that stays inside it.
 */
const asDatabase = (tx: Database): Database =>
  new Proxy(tx, {
    get(target, property, receiver) {
      if (property === "$transaction") {
        return (input: unknown) =>
          typeof input === "function"
            ? (input as (client: Database) => Promise<unknown>)(receiver)
            : Promise.all(input as Promise<unknown>[]);
      }
      return Reflect.get(target, property, receiver);
    },
  });

const ROLLBACK = "rollback";

/**
 * The suite runs over the network against a pooled Neon connection. Two full
 * runs lost that connection while a transaction was opening, and the same
 * tests passed when the runs were made again. The test code was never at
 * fault, so the harness retries that one case instead of reporting a failure.
 * The retry is bounded to a single second try, and it only covers a failure
 * raised before the test body started, so a real failure is never retried.
 */
const MAX_TRIES = 2;

/**
 * Failures that mean the transaction never opened: a dead socket, or a pooled
 * connection that did not arrive before the wait ran out. Neither is a failure
 * of the code under test, and neither has run a statement yet, so a retry is
 * safe.
 */
const openFailure =
  /econnreset|econnrefused|etimedout|epipe|connection (?:closed|error|refused|terminated|timeout)|not queryable|unable to start a transaction in the given time|timed out fetching a new connection|p1001|p1002|p1017|p2024|\b08(?:000|001|003|004|006)\b|57p0[123]/iu;

const isOpenFailure = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  const { code } = error as { code?: unknown };
  const detail = typeof code === "string" ? ` ${code}` : "";
  return openFailure.test(`${error.name}: ${error.message}${detail}`);
};

// The two tries share the 20s the harness waited for a connection before, so a
// second try still fits inside the test timeout and the failure is reported.
const transactionOptions = { maxWait: 10_000, timeout: 60_000 } as const;

export interface TestSuite {
  readonly db: Database;
  /** Run one facade use case in the app layer inside the open transaction. */
  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

const attemptTest = async (
  body: (suite: TestSuite) => Promise<void>,
  attempt: number,
  options: AppLayerOptions
): Promise<void> => {
  let bodyStarted = false;
  try {
    await client.$transaction(async (tx) => {
      // Ask for the connection before the body runs. A dropped pooled
      // connection then fails here, where a retry is safe, instead of
      // halfway through a test.
      await (tx as Database).$queryRaw`SELECT 1`;
      bodyStarted = true;
      const db = asDatabase(tx as Database);
      const runtime = ManagedRuntime.make(createAppLayer(db, options));
      try {
        await body({
          db,
          run: (effect) => runtime.runPromise(effect),
        });
      } finally {
        await runtime.dispose();
      }
      throw new Error(ROLLBACK);
    }, transactionOptions);
  } catch (error) {
    if (error instanceof Error && error.message === ROLLBACK) {
      return;
    }
    if (bodyStarted || !isOpenFailure(error)) {
      throw error;
    }
    if (attempt >= MAX_TRIES) {
      throw new Error(
        `The test could not open a database transaction after ${MAX_TRIES} tries. The database connection is down, so this run cannot be trusted.`,
        { cause: error }
      );
    }
    return attemptTest(body, attempt + 1, options);
  }
};

/**
 * Open one transaction, run the test body, and roll it back.
 * Each test sees a clean database.
 */
export const withTestDatabase = (
  body: (suite: TestSuite) => Promise<void>,
  options: AppLayerOptions = {}
): Promise<void> => attemptTest(body, 1, options);

export const closeTestDatabase = async (): Promise<void> => {
  await client.$disconnect();
};
