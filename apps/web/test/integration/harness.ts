import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { AppLayerOptions, AppServices } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import {
  Data,
  Effect,
  ManagedRuntime,
  Option,
  Predicate,
  Schema,
} from "effect";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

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
  let transactionStarts = 0;
  let savepointCounter = 0;

  const proxy: Database = new Proxy(tx, {
    get(target, property) {
      if (property === "$transaction") {
        return async <A>(
          input: ((client: Database) => Promise<A>) | readonly Promise<A>[]
        ) => {
          transactionStarts += 1;

          if (isTransactionCallback(input)) {
            savepointCounter += 1;
            const name = `test_sp_${savepointCounter}`;

            await target.$executeRawUnsafe(`SAVEPOINT ${name}`);

            try {
              const value = await input(proxy);

              await target.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);

              return value;
            } catch (error) {
              await target.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`);
              await target.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);

              throw error;
            }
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

  return { db: proxy, transactionStarts: () => transactionStarts };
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
  readonly transactionStarts: () => number;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

export const closeTestDatabase = async () => {
  await client.$disconnect();
};

const runWithRuntime = async (
  db: Database,
  transactionStarts: () => number,
  body: (suite: TestSuite) => Promise<void>,
  options?: AppLayerOptions
) => {
  const runtime = ManagedRuntime.make(createAppLayer(db, options));

  await Effect.runPromise(
    Effect.ensuring(
      Effect.tryPromise(async () => {
        await body({
          db,
          run: async (effect) => await runtime.runPromise(effect),
          transactionStarts,
        });
      }),
      Effect.promise(async () => {
        await runtime.dispose();
      })
    )
  );
};

export const withTestDatabase = async (
  body: (suite: TestSuite) => Promise<void>,
  options?: AppLayerOptions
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

        const proxy = asDatabase(tx);

        await runWithRuntime(proxy.db, proxy.transactionStarts, body, options);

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

const legacyFailure = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
});

export const moduleFailureOf = (error: Error) => mapModuleFailure(error);

export const failureSummary = (error: Error) => {
  const mapped = mapModuleFailure(error);

  if (mapped !== null) {
    return { code: mapped.code, message: mapped.message };
  }

  const legacy = Schema.decodeUnknownOption(legacyFailure)(error);

  if (Option.isSome(legacy)) {
    return { code: legacy.value.code, message: legacy.value.message };
  }

  return { code: "UNKNOWN", message: String(error) };
};

export const outcomeOf = Effect.fn("test.outcomeOf")(function* outcomeOf<
  A,
  E extends Error,
  R,
>(effect: Effect.Effect<A, E, R>) {
  return yield* effect.pipe(
    Effect.match({
      onFailure: failureSummary,
      onSuccess: () => ({ code: "ok", message: "" }),
    })
  );
});
