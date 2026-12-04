import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@catalyst-v2/db";
import type { AppLayerOptions, AppServices } from "@core/layers";
import { createAppLayer } from "@core/layers";
import { Data, Effect, ManagedRuntime, Predicate } from "effect";

import { testDatabaseUrl } from "./env";

const isTransactionCallback = <A>(
  value: ((client: Database) => Promise<A>) | readonly Promise<A>[]
): value is (client: Database) => Promise<A> => Predicate.isFunction(value);

const isPendingBatch = <A>(
  value: ((client: Database) => Promise<A>) | readonly Promise<A>[]
): value is readonly Promise<A>[] => Array.isArray(value);

const absent = undefined;

const hasProperty = <T extends object>(
  value: T,
  key: PropertyKey
): key is keyof T => key in value;

const isDatabaseClient = <T>(value: T): value is T & Database =>
  typeof value === "object" && value !== null && "$queryRaw" in value;

const asDatabase = (tx: Database) =>
  new Proxy(tx, {
    get(target, property, receiver: Database) {
      if (property === "$transaction") {
        return async <A>(
          input: ((client: Database) => Promise<A>) | readonly Promise<A>[]
        ) => {
          if (isTransactionCallback(input)) {
            return await input(receiver);
          }

          if (isPendingBatch(input)) {
            return await Promise.all(input);
          }

          throw new TypeError(
            "Prisma $transaction needs a callback or an array"
          );
        };
      }

      if (Predicate.isString(property) && hasProperty(target, property)) {
        return target[property];
      }

      return absent;
    },
  });

const ROLLBACK = "rollback";

const MAX_TRIES = 2;

const openFailure =
  /econnreset|econnrefused|etimedout|epipe|connection (?:closed|error|refused|terminated|timeout)|not queryable|unable to start a transaction in the given time|timed out fetching a new connection|p1001|p1002|p1017|p2024|\b08(?:000|001|003|004|006)\b|57p0[123]/iu;

const isOpenFailure = (error: Error) => {
  const code = "code" in error ? error.code : undefined;
  const detail = Predicate.isString(code) ? ` ${code}` : "";

  return openFailure.test(`${error.name}: ${error.message}${detail}`);
};

const transactionOptions = { maxWait: 10_000, timeout: 60_000 } as const;

class TransactionFailure extends Data.TaggedError("TransactionFailure")<{
  readonly cause: unknown;
}> {}

export interface TestSuite {
  readonly db: Database;

  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

const runWithRuntime = async (
  db: Database,
  body: (suite: TestSuite) => Promise<void>,
  options: AppLayerOptions
) => {
  const runtime = ManagedRuntime.make(createAppLayer(db, options));

  await Effect.runPromise(
    Effect.ensuring(
      Effect.tryPromise(async () => {
        await body({
          db,
          run: async (effect) => await runtime.runPromise(effect),
        });
      }),
      Effect.promise(async () => {
        await runtime.dispose();
      })
    )
  );
};

const attemptTest = async (
  body: (suite: TestSuite) => Promise<void>,
  attempt: number,
  options: AppLayerOptions
) => {
  let bodyStarted = false;

  const outcome = await Effect.runPromise(
    Effect.match(
      Effect.tryPromise({
        catch: (cause) => new TransactionFailure({ cause }),
        try: async () =>
          await client.$transaction(async (tx) => {
            if (!isDatabaseClient(tx)) {
              throw new Error(
                "Prisma did not pass a usable transaction client"
              );
            }

            await tx.$queryRaw`SELECT 1`;
            bodyStarted = true;

            await runWithRuntime(asDatabase(tx), body, options);

            throw new Error(ROLLBACK);
          }, transactionOptions),
      }),
      {
        onFailure: (failure) => {
          const { cause } = failure;

          if (cause instanceof Error && cause.message === ROLLBACK) {
            return { kind: "done" } as const;
          }

          if (
            bodyStarted ||
            !(cause instanceof Error) ||
            !isOpenFailure(cause)
          ) {
            return { error: cause, kind: "throw" } as const;
          }

          if (attempt >= MAX_TRIES) {
            return {
              error: new Error(
                `The test could not open a database transaction after ${MAX_TRIES} tries. The database connection is down, so this run cannot be trusted.`,
                { cause }
              ),
              kind: "throw",
            } as const;
          }

          return { kind: "retry" } as const;
        },
        onSuccess: () => ({ kind: "done" }) as const,
      }
    )
  );

  if (outcome.kind === "throw") {
    throw outcome.error;
  }

  if (outcome.kind === "retry") {
    await attemptTest(body, attempt + 1, options);
  }
};

export const withTestDatabase = async (
  body: (suite: TestSuite) => Promise<void>,
  options: AppLayerOptions = {}
) => {
  await attemptTest(body, 1, options);
};

export const closeTestDatabase = async () => {
  await client.$disconnect();
};
