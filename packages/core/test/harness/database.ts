import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@catalyst-v2/db";
import { ManagedRuntime } from "effect";
import type { Effect } from "effect";

import type { AppServices } from "../../src/layers";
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

export interface TestSuite {
  readonly db: Database;
  /** Run one facade use case in the app layer inside the open transaction. */
  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

/**
 * Open one transaction, run the test body, and roll it back.
 * Each test sees a clean database.
 */
export const withTestDatabase = async (
  body: (suite: TestSuite) => Promise<void>
): Promise<void> => {
  try {
    await client.$transaction(
      async (tx) => {
        const db = asDatabase(tx as Database);
        const runtime = ManagedRuntime.make(createAppLayer(db));
        try {
          await body({
            db,
            run: (effect) => runtime.runPromise(effect),
          });
        } finally {
          await runtime.dispose();
        }
        throw new Error(ROLLBACK);
      },
      { maxWait: 20_000, timeout: 60_000 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === ROLLBACK) {
      return;
    }
    throw error;
  }
};

export const closeTestDatabase = async (): Promise<void> => {
  await client.$disconnect();
};
