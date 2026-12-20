import type { Database } from "@catalyst-v2/db";
import { createAppLayer } from "@core/layers";
import type { AppLayerOptions, ResiliencePolicy } from "@core/layers";
import {
  FileStorage,
  fileStorageError,
} from "@core/modules/documents/documents.public";
import type { FileStorageContract } from "@core/modules/documents/documents.public";
import { Effect, Layer, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

const fakeDatabase = Schema.decodeUnknownSync(
  Schema.declare<Database>(
    (value): value is Database => typeof value === "object" && value !== null
  )
)({});

const uploadInput = {
  bytes: new Uint8Array([1, 2, 3]),
  contentType: "application/pdf",
  key: "files/2026/06/example",
};

const fastPolicy = (overrides?: Partial<ResiliencePolicy>) =>
  ({
    baseDelay: "1 millis",
    retries: 2,
    timeout: "100 millis",
    ...overrides,
  }) satisfies ResiliencePolicy;

const runStorage = <A, E>(
  use: (storage: FileStorageContract) => Effect.Effect<A, E>,
  contract: FileStorageContract,
  policy: ResiliencePolicy,
  options?: Omit<AppLayerOptions, "fileStorage" | "fileStoragePolicy">
) => {
  const layer = createAppLayer(fakeDatabase, {
    ...options,
    fileStorage: Layer.succeed(FileStorage, FileStorage.of(contract)),
    fileStoragePolicy: policy,
  });

  return Effect.gen(function* runStorageProgram() {
    const storage = yield* FileStorage;

    return yield* use(storage);
  }).pipe(
    Effect.provide(layer),
    Effect.match({
      onFailure: (error) => error,
      onSuccess: (value) => value,
    })
  );
};

const failureOf = (contract: Partial<FileStorageContract>) =>
  ({
    delete: () => Effect.die("unexpected storage delete"),
    downloadLink: () => Effect.die("unexpected storage download link"),
    upload: () => Effect.die("unexpected storage upload"),
    ...contract,
  }) satisfies FileStorageContract;

describe("Resilient FileStorage decorator", () => {
  it("times out a slow upload and interrupts the source", async () => {
    let interrupted = false;

    const result = await Effect.runPromise(
      runStorage(
        (storage) => storage.upload({ ...uploadInput, key: "slow" }),
        failureOf({
          upload: () =>
            Effect.sleep("200 millis").pipe(
              Effect.as(undefined),
              Effect.onInterrupt(() =>
                Effect.sync(() => {
                  interrupted = true;
                })
              )
            ),
        }),
        fastPolicy({ retries: 0, timeout: "10 millis" })
      )
    );

    expect({ interrupted, result }).toMatchObject({
      interrupted: true,
      result: {
        _tag: "FileStorageError",
        reason: "storage_timeout",
        transient: true,
      },
    });
  });

  it("retries transient upload failures and succeeds on a later attempt", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runStorage(
        (storage) => storage.upload({ ...uploadInput, key: "transient" }),
        failureOf({
          upload: () =>
            Effect.suspend(() => {
              attempts += 1;

              return attempts < 3
                ? Effect.fail(
                    fileStorageError({
                      detail: "same detail",
                      reason: "storage_failed",
                      transient: true,
                    })
                  )
                : Effect.void;
            }),
        }),
        fastPolicy()
      )
    );

    expect({ attempts, result }).toStrictEqual({
      attempts: 3,
      result: undefined,
    });
  });

  it("does not retry a permanent delete failure with the same detail text", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runStorage(
        (storage) => storage.delete("files/2026/06/example"),
        failureOf({
          delete: () =>
            Effect.suspend(() => {
              attempts += 1;

              return Effect.fail(
                fileStorageError({
                  detail: "same detail",
                  reason: "storage_failed",
                  transient: false,
                })
              );
            }),
        }),
        fastPolicy()
      )
    );

    expect({ attempts, result }).toMatchObject({
      attempts: 1,
      result: {
        _tag: "FileStorageError",
        detail: "same detail",
        reason: "storage_failed",
        transient: false,
      },
    });
  });

  it("returns the last error after retries are exhausted", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runStorage(
        (storage) => storage.upload({ ...uploadInput, key: "exhausted" }),
        failureOf({
          upload: () =>
            Effect.suspend(() => {
              attempts += 1;

              return Effect.fail(
                fileStorageError({
                  detail: "still failing",
                  reason: "storage_failed",
                  transient: true,
                })
              );
            }),
        }),
        fastPolicy()
      )
    );

    expect({ attempts, result }).toMatchObject({
      attempts: 3,
      result: {
        _tag: "FileStorageError",
        detail: "still failing",
        reason: "storage_failed",
        transient: true,
      },
    });
  });

  it("applies the retry policy to signed download links too", async () => {
    let attempts = 0;

    const result = await Effect.runPromise(
      runStorage(
        (storage) =>
          storage.downloadLink({
            contentType: "application/pdf",
            expiresInSeconds: 300,
            fileName: "proof.pdf",
            inline: false,
            key: "files/2026/06/example",
          }),
        failureOf({
          downloadLink: () =>
            Effect.suspend(() => {
              attempts += 1;

              return attempts < 2
                ? Effect.fail(
                    fileStorageError({
                      reason: "storage_failed",
                      transient: true,
                    })
                  )
                : Effect.succeed("https://storage.test/signed");
            }),
        }),
        fastPolicy()
      )
    );

    expect({ attempts, result }).toStrictEqual({
      attempts: 2,
      result: "https://storage.test/signed",
    });
  });
});
