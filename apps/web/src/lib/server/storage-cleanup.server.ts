import { FileStorage } from "@catalyst-v2/core/documents";
import { Effect, Result } from "effect";

export const deleteStoredFile = (storageKey: string) =>
  Effect.gen(function* deleteStoredFileEffect() {
    const storage = yield* FileStorage;

    return yield* storage.delete(storageKey);
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logError("Could not delete a stored file after failure.", {
        cause,
        storageKey,
      })
    )
  );

export const deleteStoredFiles = (storageKeys: readonly string[]) =>
  Effect.forEach(storageKeys, deleteStoredFile, { discard: true });

export const removeStoredFileOnFailure = <A, E, R>(
  storageKey: string,
  effect: Effect.Effect<A, E, R>
) =>
  Effect.gen(function* removeStoredFileOnFailureEffect() {
    const result = yield* Effect.result(effect);

    if (Result.isFailure(result)) {
      yield* deleteStoredFile(storageKey);

      return yield* Effect.fail(result.failure);
    }

    return result.success;
  });
