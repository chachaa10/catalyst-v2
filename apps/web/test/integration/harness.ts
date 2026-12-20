import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { AppServices } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Data, Effect, ManagedRuntime, Predicate } from "effect";

import { testDatabaseUrl } from "./env";

const isTransactionCallback = <A>(
  value: ((client: Database) => Promise<A>) | readonly Promise<A>[]
): value is (client: Database) => Promise<A> => Predicate.isFunction(value);

const isPendingBatch = <A>(
  value: ((client: Database) => Promise<A>) | readonly Promise<A>[]
): value is readonly Promise<A>[] => Array.isArray(value);

const hasProperty = <T extends object>(
  value: T,
  key: PropertyKey
): key is keyof T => key in value;

const absent = undefined;

const isDatabaseClient = <T>(value: T): value is T & Database =>
  typeof value === "object" && value !== null && "$queryRaw" in value;

const asDatabase = (tx: Database) => {
  const proxy: Database = new Proxy(tx, {
    get(target, property) {
      if (property === "$transaction") {
        return async <A>(
          input: ((client: Database) => Promise<A>) | readonly Promise<A>[]
        ) => {
          if (isTransactionCallback(input)) {
            return await input(proxy);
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

  return proxy;
};

class HarnessFailure extends Data.TaggedError("HarnessFailure")<{
  readonly cause: unknown;
  readonly rollback: boolean;
}> {}

const asHarnessFailure = (cause: unknown) =>
  cause instanceof HarnessFailure
    ? cause
    : new HarnessFailure({ cause, rollback: false });

const transactionOptions = { maxWait: 10_000, timeout: 60_000 } as const;

export interface TestSuite {
  readonly db: Database;

  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

export const closeTestDatabase = async () => {
  await client.$disconnect();
};

const runWithRuntime = async (
  db: Database,
  body: (suite: TestSuite) => Promise<void>
) => {
  const runtime = ManagedRuntime.make(createAppLayer(db));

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

export const withTestDatabase = async (
  body: (suite: TestSuite) => Promise<void>
) => {
  const program = Effect.tryPromise({
    catch: asHarnessFailure,
    try: async () => {
      await client.$transaction(async (tx) => {
        if (!isDatabaseClient(tx)) {
          throw new HarnessFailure({
            cause: new Error("Prisma did not pass a usable transaction client"),
            rollback: false,
          });
        }

        await tx.$queryRaw`SELECT 1`;

        await runWithRuntime(asDatabase(tx), body);

        throw new HarnessFailure({
          cause: new Error("rollback"),
          rollback: true,
        });
      }, transactionOptions);
    },
  });

  const result = await Effect.runPromise(Effect.result(program));

  if (result._tag === "Success") {
    return;
  }

  if (result.failure.rollback) {
    return;
  }

  throw result.failure.cause;
};

export const seedAdmin = async (db: Database) => {
  const institution = await db.institution.create({
    data: { name: "La Concepcion College", slug: "main" },
  });

  const admin = await db.user.create({
    data: {
      email: "ada-admin@test.local",
      givenName: "Ada",
      institutionId: institution.id,
      name: "Ada Admin",
      role: "admin",
      slug: "test-admin",
      status: "active",
      surname: "Admin",
    },
  });

  const actor: Actor = {
    assignmentId: admin.slug,
    role: "admin",
    scopeId: String(institution.id),
    scopeType: "institution",
    userId: String(admin.id),
  };

  return { actor, institutionId: String(institution.id) };
};

export const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<
  A,
  E extends { code: string; message: string },
  R,
>(effect: Effect.Effect<A, E, R>) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: (error) => ({ code: error.code, message: error.message }),
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});
