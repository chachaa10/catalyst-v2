import type { Database } from "@catalyst-v2/db";
import type { Cause } from "effect";
import { Context, Data, Effect, Exit, Option } from "effect";

import { DatabaseService } from "./database";

export type DatabaseClient = Parameters<
  Parameters<Database["$transaction"]>[0]
>[0];

export interface TransactionHandle {
  readonly active: boolean;
  readonly db: DatabaseClient;
}

type TransactionServiceKey = Context.Service<
  TransactionServiceKey,
  TransactionHandle
>;

const transactionServiceKey = Context.Service<
  TransactionServiceKey,
  TransactionHandle
>("catalyst-v2/shared/TransactionService");

export type TransactionService = TransactionServiceKey;

export { transactionServiceKey as TransactionService };

export class TransactionError extends Data.TaggedError("TransactionError")<{
  readonly cause: unknown;
  readonly reason: "transaction_failed";
  readonly transient: true;
}> {}

export const withActiveDatabase = <A, E, R>(
  use: (db: DatabaseClient) => Effect.Effect<A, E, R>
) =>
  Effect.gen(function* withActiveDatabaseEffect() {
    const current = yield* Effect.serviceOption(transactionServiceKey);

    if (Option.isNone(current)) {
      return yield* Effect.die("TransactionService unavailable");
    }

    return yield* use(current.value.db);
  });

type RepositoryMethod = (
  ...args: readonly unknown[]
) => Effect.Effect<unknown, Error, TransactionService>;

type RepositoryBuilder<T extends object> = (db: Database) => T;

interface TransactionState<E> {
  cause: Cause.Cause<E> | null;
}

const isRepositoryDatabase = (db: DatabaseClient): db is Database =>
  db.user !== undefined;

const isStringProperty = (property: string | symbol): property is string =>
  typeof property === "string";

const isRepositoryMethod = (value: unknown): value is RepositoryMethod =>
  typeof value === "function";

const unknownRepositoryMethod = (property: string) =>
  Effect.die(new TypeError(`Unknown repository method: ${property}`));

const repositoryMethodEffect = <T extends object>(
  build: RepositoryBuilder<T>,
  db: DatabaseClient,
  property: string,
  args: readonly unknown[]
) => {
  if (!isRepositoryDatabase(db)) {
    return unknownRepositoryMethod(property);
  }

  const methods = build(db);
  let method: RepositoryMethod | undefined;

  for (const key in methods) {
    if (key === property) {
      const value = methods[key];

      if (isRepositoryMethod(value)) {
        method = value;
      }
    }
  }

  if (method === undefined) {
    return unknownRepositoryMethod(property);
  }

  return method(...args);
};

export function repositoryOnActiveDatabase<T extends object>(
  build: RepositoryBuilder<T>
): T;
export function repositoryOnActiveDatabase<T extends object>(
  build: RepositoryBuilder<T>
) {
  return new Proxy(
    {},
    {
      get: (...traps) => {
        const [, property] = traps;

        let result: RepositoryMethod | undefined;

        if (isStringProperty(property) && property !== "then") {
          result = (...args: readonly unknown[]) =>
            withActiveDatabase((db) =>
              repositoryMethodEffect(build, db, property, args)
            );
        }

        return result;
      },
    }
  );
}

export const withTransaction = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* withTransactionEffect() {
    const current = yield* transactionServiceKey;

    if (current.active) {
      return yield* effect;
    }

    const { db } = yield* DatabaseService;
    const context = yield* Effect.context<R | TransactionService>();
    const state: TransactionState<E> = { cause: null };

    const outcome = yield* Effect.result(
      Effect.tryPromise({
        catch: (cause) =>
          new TransactionError({
            cause,
            reason: "transaction_failed",
            transient: true,
          }),
        try: async () =>
          await db.$transaction(async (tx) => {
            const exit = await Effect.runPromiseExitWith(
              Context.add(
                context,
                transactionServiceKey,
                transactionServiceKey.of({ active: true, db: tx })
              )
            )(effect);

            if (Exit.isFailure(exit)) {
              state.cause = exit.cause;

              return await Effect.runPromiseWith(context)(
                Effect.fail(
                  new TransactionError({
                    cause: exit.cause,
                    reason: "transaction_failed",
                    transient: true,
                  })
                )
              );
            }

            return exit.value;
          }),
      })
    );

    if (state.cause !== null) {
      return yield* Effect.failCause(state.cause);
    }

    if (outcome._tag === "Failure") {
      return yield* outcome.failure;
    }

    return outcome.success;
  });

export const mapTransactionFailure = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  mapError: (cause: TransactionError) => E
) =>
  withTransaction(effect).pipe(
    Effect.mapError((cause) =>
      cause instanceof TransactionError ? mapError(cause) : cause
    )
  );
