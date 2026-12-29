import {
  DocumentsRepository,
  FileStorage,
  fileStorageError,
  purgeExpiredFiles,
  uploadStoredFile,
} from "@core/modules/documents/documents.public";
import type {
  DocumentsRepositoryContract,
  ExpiredFileCandidate,
  FileStorageContract,
  FileUploadInput,
} from "@core/modules/documents/documents.public";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

const quotaBytes = 8 * 1024 * 1024 * 1024;

const uploadInput = {
  bytes: new Uint8Array([1, 2, 3]),
  contentType: "application/pdf",
  key: "files/2026/06/example",
} satisfies FileUploadInput;

const unusedRepository = {
  createCompanyLogoFile: () => Effect.die("unexpected logo create"),
  createDocument: () => Effect.die("unexpected document create"),
  createLibraryFile: () => Effect.die("unexpected library file create"),
  deleteExpiredUnreferencedFile: () =>
    Effect.die("unexpected expired file delete"),
  findFile: () => Effect.die("unexpected file read"),
  isVerificationEvidence: () => Effect.die("unexpected evidence check"),
  listExpiredUnreferencedFiles: () =>
    Effect.die("unexpected expired file list"),
  listLibrary: () => Effect.die("unexpected library list"),
  resolveAccess: () => Effect.die("unexpected access check"),
  resolveAccessByStorageKey: () =>
    Effect.die("unexpected storage key access check"),
  resolveUploadOwner: () => Effect.die("unexpected upload owner check"),
  userBytes: () => Effect.succeed(0),
  sumStoredBytes: Effect.die("unexpected stored bytes sum"),
} satisfies DocumentsRepositoryContract;

const repositoryOf = (overrides: Partial<DocumentsRepositoryContract>) => ({
  ...unusedRepository,
  ...overrides,
});

const storageOf = (overrides: Partial<FileStorageContract>) =>
  ({
    delete: () => Effect.die("unexpected storage delete"),
    downloadLink: () => Effect.die("unexpected storage download link"),
    upload: () => Effect.die("unexpected storage upload"),
    ...overrides,
  }) satisfies FileStorageContract;

const runWithServices = <A, E>(
  effect: Effect.Effect<A, E, DocumentsRepository | FileStorage>,
  repository: DocumentsRepositoryContract,
  storage: FileStorageContract
) =>
  effect.pipe(
    Effect.provideService(
      DocumentsRepository,
      DocumentsRepository.of(repository)
    ),
    Effect.provideService(FileStorage, FileStorage.of(storage))
  );

describe("uploadStoredFile storage budget", () => {
  it("uploads when stored bytes plus incoming bytes fit the budget", async () => {
    const uploads: FileUploadInput[] = [];
    let sumCalls = 0;

    const repository = repositoryOf({
      sumStoredBytes: Effect.suspend(() => {
        sumCalls += 1;

        return Effect.succeed(quotaBytes - uploadInput.bytes.byteLength);
      }),
    });

    const storage = storageOf({
      upload: (input) =>
        Effect.sync(() => {
          uploads.push(input);
        }),
    });

    const outcome = await Effect.runPromise(
      runWithServices(uploadStoredFile(uploadInput), repository, storage).pipe(
        Effect.match({
          onFailure: (error) => ({ ok: false, reason: error.reason }),
          onSuccess: () => ({ ok: true }),
        })
      )
    );

    expect(outcome).toStrictEqual({ ok: true });
    expect(sumCalls).toBe(1);
    expect(uploads).toStrictEqual([uploadInput]);
  });

  it("rejects an upload over budget after one bounded purge attempt", async () => {
    const candidates = [
      { id: "expired-1", storageKey: "files/2026/06/expired-1" },
      { id: "expired-2", storageKey: "files/2026/06/expired-2" },
      { id: "expired-3", storageKey: "files/2026/06/expired-3" },
    ] satisfies ExpiredFileCandidate[];

    const listInputs: { limit: number; now: Date }[] = [];
    const deletedKeys: string[] = [];
    const deletedRows: string[] = [];
    const uploads: FileUploadInput[] = [];
    let sumCalls = 0;

    const repository = repositoryOf({
      deleteExpiredUnreferencedFile: (input) =>
        Effect.sync(() => {
          deletedRows.push(input.id);

          return true;
        }),
      listExpiredUnreferencedFiles: (input) =>
        Effect.sync(() => {
          listInputs.push(input);

          return candidates;
        }),
      sumStoredBytes: Effect.suspend(() => {
        sumCalls += 1;

        return Effect.succeed(quotaBytes);
      }),
    });

    const storage = storageOf({
      delete: (key) =>
        Effect.sync(() => {
          deletedKeys.push(key);
        }),
      upload: (input) =>
        Effect.sync(() => {
          uploads.push(input);
        }),
    });

    const outcome = await Effect.runPromise(
      runWithServices(uploadStoredFile(uploadInput), repository, storage).pipe(
        Effect.match({
          onFailure: (error) => ({
            reason: error.reason,
            tag: error._tag,
            transient: error.transient,
          }),
          onSuccess: () => null,
        })
      )
    );

    expect(outcome).toStrictEqual({
      reason: "storage_quota_exceeded",
      tag: "FileStorageError",
      transient: false,
    });
    expect({
      deletedKeys,
      deletedRows,
      hasNow: listInputs[0]?.now instanceof Date,
      limit: listInputs[0]?.limit,
      sumCalls,
      uploadCount: uploads.length,
    }).toStrictEqual({
      deletedKeys: candidates.map((item) => item.storageKey),
      deletedRows: candidates.map((item) => item.id),
      hasNow: true,
      limit: 3,
      sumCalls: 2,
      uploadCount: 0,
    });
  });

  it("purges expired files before retrying an upload over budget", async () => {
    const deletedKeys: string[] = [];
    const uploads: FileUploadInput[] = [];
    let sumCalls = 0;

    const repository = repositoryOf({
      deleteExpiredUnreferencedFile: () => Effect.succeed(true),
      listExpiredUnreferencedFiles: () =>
        Effect.succeed([
          { id: "expired-1", storageKey: "files/2026/06/expired-1" },
        ]),
      sumStoredBytes: Effect.suspend(() => {
        sumCalls += 1;

        return Effect.succeed(sumCalls === 1 ? quotaBytes : 1024);
      }),
    });

    const storage = storageOf({
      delete: (key) =>
        Effect.sync(() => {
          deletedKeys.push(key);
        }),
      upload: (input) =>
        Effect.sync(() => {
          uploads.push(input);
        }),
    });

    const outcome = await Effect.runPromise(
      runWithServices(uploadStoredFile(uploadInput), repository, storage).pipe(
        Effect.match({
          onFailure: (error) => ({ ok: false, reason: error.reason }),
          onSuccess: () => ({ ok: true }),
        })
      )
    );

    expect(outcome).toStrictEqual({ ok: true });
    expect(sumCalls).toBe(2);
    expect(deletedKeys).toStrictEqual(["files/2026/06/expired-1"]);
    expect(uploads).toStrictEqual([uploadInput]);
  });
});

describe("expired file purge", () => {
  it("skips expired files whose storage delete fails and continues", async () => {
    const deletedRows: string[] = [];
    const listInputs: { limit: number; now: Date }[] = [];
    const now = new Date("2026-06-01T00:00:00.000Z");

    const repository = repositoryOf({
      deleteExpiredUnreferencedFile: (input) =>
        Effect.sync(() => {
          deletedRows.push(input.id);

          return true;
        }),
      listExpiredUnreferencedFiles: (input) =>
        Effect.sync(() => {
          listInputs.push(input);

          return [
            { id: "failed-delete", storageKey: "files/2026/06/failed" },
            { id: "removed-file", storageKey: "files/2026/06/removed" },
          ];
        }),
    });

    const storage = storageOf({
      delete: (key) =>
        key === "files/2026/06/failed"
          ? Effect.fail(
              fileStorageError({
                reason: "storage_failed",
                transient: true,
              })
            )
          : Effect.void,
    });

    const result = await Effect.runPromise(
      runWithServices(
        purgeExpiredFiles({ limit: 10, now }),
        repository,
        storage
      )
    );

    expect(result).toStrictEqual({ removed: 1, skipped: 1 });
    expect({ deletedRows, listInputs }).toStrictEqual({
      deletedRows: ["removed-file"],
      listInputs: [{ limit: 10, now }],
    });
  });

  it("skips a candidate whose file row is still referenced", async () => {
    const repository = repositoryOf({
      deleteExpiredUnreferencedFile: () => Effect.succeed(false),
      listExpiredUnreferencedFiles: () =>
        Effect.succeed([
          { id: "referenced-file", storageKey: "files/2026/06/referenced" },
        ]),
    });

    const storage = storageOf({ delete: () => Effect.void });
    const now = new Date("2026-06-01T00:00:00.000Z");

    const result = await Effect.runPromise(
      runWithServices(
        purgeExpiredFiles({ limit: 10, now }),
        repository,
        storage
      )
    );

    expect(result).toStrictEqual({ removed: 0, skipped: 1 });
  });

  it("does not query candidates when the limit is zero", async () => {
    const repository = repositoryOf({});
    const storage = storageOf({});
    const now = new Date("2026-06-01T00:00:00.000Z");

    const result = await Effect.runPromise(
      runWithServices(purgeExpiredFiles({ limit: 0, now }), repository, storage)
    );

    expect(result).toStrictEqual({ removed: 0, skipped: 0 });
  });
});
