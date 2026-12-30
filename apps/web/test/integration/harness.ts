import type { Actor } from "@catalyst-v2/core/identity";
import { createAppLayer } from "@catalyst-v2/core/layers";
import type { AppLayerOptions, AppServices } from "@catalyst-v2/core/layers";
import type { Database } from "@catalyst-v2/db";
import { createPrismaClient } from "@db/index";
import { Data, Effect, ManagedRuntime, Option, Schema } from "effect";

import { mapModuleFailure } from "@/lib/server/module-error-mapping.server";

import { testDatabaseUrl } from "./env";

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
  await client.close();
};

const runWithRuntime = async (
  db: Database,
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
      await client.transaction(async (tx) => {
        await runWithRuntime(tx as unknown as Database, body, options);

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
