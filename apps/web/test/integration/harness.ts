import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { AppLayerOptions, AppServices } from "@catalyst-v2/core/layers";
import type { Database, DatabaseClient } from "@catalyst-v2/db";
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
import { truncateTestDatabase } from "./truncate";

class HarnessFailure extends Data.TaggedError("HarnessFailure")<{
  readonly cause: unknown;
  readonly rollback: boolean;
}> {}

const asHarnessFailure = (cause: unknown) =>
  cause instanceof HarnessFailure
    ? cause
    : new HarnessFailure({ cause, rollback: false });

export interface TestSuite {
  readonly db: Database;

  run: <A, E>(effect: Effect.Effect<A, E, AppServices>) => Promise<A>;
}

const client = createPrismaClient({ DATABASE_URL: testDatabaseUrl() });

export const closeTestDatabase = async () => {
  await Promise.resolve();
};

const isRepositoryDatabase = (db: DatabaseClient): db is Database =>
  Predicate.isObject(db) &&
  "orm" in db &&
  "sql" in db &&
  "raw" in db &&
  "query" in db &&
  "execute" in db &&
  "transaction" in db;

const runWithRuntime = async (
  db: DatabaseClient,
  body: (suite: TestSuite) => Promise<void>,
  options?: AppLayerOptions
) => {
  if (!isRepositoryDatabase(db)) {
    throw new Error("Expected a database client with repository support.");
  }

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

export interface TestDatabaseOptions extends AppLayerOptions {
  readonly isolation?: "transaction" | "truncate";
}

export const withTestDatabase = async (
  body: (suite: TestSuite) => Promise<void>,
  options: TestDatabaseOptions = {}
) => {
  if (options.isolation === "truncate") {
    await truncateTestDatabase(client);

    try {
      await runWithRuntime(client, body, options);
    } finally {
      await truncateTestDatabase(client);
    }

    return;
  }

  const program = Effect.tryPromise({
    catch: asHarnessFailure,
    try: async () => {
      await client.transaction(async (tx) => {
        await runWithRuntime(tx, body, options);

        throw new HarnessFailure({
          cause: new Error("rollback"),
          rollback: true,
        });
      });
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
  const institution = await db.orm.public.Institution.create({
    name: "La Concepcion College",
    slug: "main",
  });

  const admin = await db.orm.public.User.create({
    email: "ada-admin@test.local",
    givenName: "Ada",
    institutionId: institution.id,
    name: "Ada Admin",
    role: "admin",
    slug: "test-admin",
    status: "active",
    surname: "Admin",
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
