import { FileStorage, fileStorageError } from "@catalyst-v2/core/documents";
import type { FileStorageContract } from "@catalyst-v2/core/documents";
import { Effect, Exit, Layer, Result } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  deleteStoredFile,
  deleteStoredFiles,
  removeStoredFileOnFailure,
} from "@/lib/server/storage-cleanup.server";

const storageLayer = (contract: Partial<FileStorageContract>) =>
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      delete: () => Effect.void,
      downloadLink: () => Effect.succeed("/files/test"),
      upload: () => Effect.void,
      ...contract,
    })
  );

const outcomeOf = async <A, E>(
  effect: Effect.Effect<A, E, FileStorage>,
  layer: Layer.Layer<FileStorage>
) => await Effect.runPromise(Effect.result(effect).pipe(Effect.provide(layer)));

describe("stored file cleanup", () => {
  it("deletes the uploaded key when the database step fails", async () => {
    const deleted: string[] = [];

    const original = {
      code: "DATABASE",
      message: "Could not save the record.",
    };

    const outcome = await outcomeOf(
      removeStoredFileOnFailure("files/2026/07/failed", Effect.fail(original)),
      storageLayer({
        delete: (key) =>
          Effect.sync(() => {
            deleted.push(key);
          }),
      })
    );

    expect(deleted).toStrictEqual(["files/2026/07/failed"]);
    expect(Result.isFailure(outcome) ? outcome.failure : null).toBe(original);
  });

  it("does not delete the key when the database step succeeds", async () => {
    const deleted: string[] = [];

    const outcome = await outcomeOf(
      removeStoredFileOnFailure("files/2026/07/saved", Effect.succeed("saved")),
      storageLayer({
        delete: (key) =>
          Effect.sync(() => {
            deleted.push(key);
          }),
      })
    );

    expect(deleted).toStrictEqual([]);
    expect(Result.isSuccess(outcome) ? outcome.success : null).toBe("saved");
  });

  it("keeps the original failure when cleanup fails", async () => {
    const original = new Error("original database failure");

    const outcome = await outcomeOf(
      removeStoredFileOnFailure(
        "files/2026/07/cleanup-failed",
        Effect.fail(original)
      ),
      storageLayer({
        delete: () =>
          Effect.fail(
            fileStorageError({
              detail: "delete failed",
              reason: "storage_failed",
              transient: true,
            })
          ),
      })
    );

    expect(Result.isFailure(outcome) ? outcome.failure : null).toBe(original);
  });

  it("ignores a cleanup failure when deleting directly", async () => {
    const exit = await Effect.runPromiseExit(
      deleteStoredFile("files/2026/07/direct").pipe(
        Effect.provide(
          storageLayer({
            delete: () =>
              Effect.fail(
                fileStorageError({
                  reason: "storage_failed",
                  transient: true,
                })
              ),
          })
        )
      )
    );

    expect(Exit.isSuccess(exit)).toBeTruthy();
  });

  it("attempts every key when one cleanup fails", async () => {
    const attempted: string[] = [];

    const outcome = await outcomeOf(
      deleteStoredFiles(["files/2026/07/first", "files/2026/07/second"]),
      storageLayer({
        delete: (key) =>
          Effect.suspend(() => {
            attempted.push(key);

            return key.endsWith("first")
              ? Effect.fail(
                  fileStorageError({
                    reason: "storage_failed",
                    transient: true,
                  })
                )
              : Effect.void;
          }),
      })
    );

    expect(attempted).toStrictEqual([
      "files/2026/07/first",
      "files/2026/07/second",
    ]);
    expect(Result.isSuccess(outcome)).toBeTruthy();
  });
});
