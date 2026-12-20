import type { Database } from "@catalyst-v2/db";
import type { Cause } from "effect";
import { Context, Data, Effect, Exit } from "effect";

import { DatabaseService } from "./database";

export type DatabaseClient = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

export interface TransactionHandle {
  readonly active: boolean;
  readonly db: DatabaseClient;
}

export class TransactionService extends Context.Service<
  TransactionService,
  TransactionHandle
>()("catalyst-v2/shared/TransactionService") {}

export class TransactionError extends Data.TaggedError("TransactionError")<{
  readonly cause: unknown;
  readonly reason: "transaction_failed";
  readonly transient: true;
}> {}

export const withActiveDatabase = <A, E, R>(
  use: (db: DatabaseClient) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* withActiveDatabaseEffect() {
    const { db } = yield* TransactionService;

    return yield* use(db);
  });

type RepositoryMethod = (
  ...args: readonly unknown[]
) => Effect.Effect<unknown, unknown>;

export const repositoryOnActiveDatabase = <T extends object>(
  build: (db: Database) => T
): T =>
  new Proxy({} as T, {
    get(_target, property) {
      if (typeof property !== "string" || property === "then") {
        return;
      }

      return (...args: readonly unknown[]) =>
        withActiveDatabase((db) => {
          const methods = build(db as Database) as Record<
            string,
            RepositoryMethod
          >;

          const method = methods[property];

          if (method === undefined) {
            return Effect.sync(() => {
              throw new TypeError(`Unknown repository method: ${property}`);
            });
          }

          return method(...args);
        });
    },
  });

class RollbackSignal extends Error {}

export const withTransaction = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<
  A,
  E | TransactionError,
  R | DatabaseService | TransactionService
> =>
  Effect.gen(function* withTransactionEffect() {
    const current = yield* TransactionService;

    if (current.active) {
      return yield* effect;
    }

    const { db } = yield* DatabaseService;
    const context = yield* Effect.context<R | TransactionService>();
    const state: { cause: Cause.Cause<E> | null } = { cause: null };

    const outcome = yield* Effect.tryPromise({
      catch: (cause) =>
        new TransactionError({
          cause,
          reason: "transaction_failed",
          transient: true,
        }),
      try: async (): Promise<
        | { readonly _tag: "Success"; readonly value: A }
        | { readonly _tag: "Failure"; readonly cause: Cause.Cause<E> }
      > => {
        try {
          const value = await db.$transaction(async (tx) => {
            const exit = await Effect.runPromiseExitWith(
              Context.add(
                context,
                TransactionService,
                TransactionService.of({ active: true, db: tx })
              )
            )(effect);

            if (Exit.isFailure(exit)) {
              state.cause = exit.cause;

              throw new RollbackSignal();
            }

            return exit.value;
          });

          return { _tag: "Success", value };
        } catch (error) {
          if (state.cause !== null) {
            return { _tag: "Failure", cause: state.cause };
          }

          throw error;
        }
      },
    });

    if (outcome._tag === "Failure") {
      return yield* Effect.failCause(outcome.cause);
    }

    return outcome.value;
  });
